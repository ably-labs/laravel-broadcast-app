import { test, expect, PRESENCE_SYNC, type Session, activePane, expectSeenOnce, expectSeenOnceAs, joinPrivate, joinPublic, leave, messages, send, tab, uniqueRoom, waitForPresence } from '../support/fixtures';

// Alice has two tabs open and Bob has one; all three are in the same private and public room, with the public room's tab showing.
async function aliceInTwoTabsAndBob(openUser: (name: string) => Promise<Session>) {
    const alice = await openUser('Alice');
    const aliceTab2 = await alice.openTab();
    const bob = await openUser('Bob');
    const pages = [alice.page, aliceTab2, bob.page];
    const [privateRoom, publicRoom] = [uniqueRoom('room'), uniqueRoom('news')];
    for (const page of pages) {
        await joinPrivate(page, privateRoom);
        await joinPublic(page, publicRoom);
    }
    const show = async (room: string) => {
        for (const page of pages) await tab(page, room).click();
    };
    return { pages, privateRoom, publicRoom, show };
}

test('my message reaches all my tabs once', async ({ openUser }) => {
    const { pages, privateRoom, publicRoom, show } = await aliceInTwoTabsAndBob(openUser);
    const [tab1] = pages;

    // A private message is a whisper: tab 1 shows its own copy, and the other two get it from Ably.
    await show(privateRoom);
    await send(tab1, 'hello room');
    await expectSeenOnce(tab1, pages, 'user', 'Alice: hello room');

    // A public message comes back from the server to everyone, the sender's tabs included.
    await show(publicRoom);
    await send(tab1, 'hello everyone');
    await expectSeenOnce(tab1, pages, 'broadcast', 'hello everyone');
});

test('others see that I am typing, and my own tabs do not', async ({ openUser }) => {
    const { pages, privateRoom, show } = await aliceInTwoTabsAndBob(openUser);
    const [tab1, tab2, bob] = pages;
    await show(privateRoom);

    // The sending tab never receives its own whisper (Echo sends with echoMessages off), so the other tab is the real check:
    // watch it for the whole time Alice types.
    const tab2Shown = activePane(tab2)
        .getByTestId('typing')
        .filter({ hasText: 'is typing' })
        .waitFor({ timeout: 3_000 })
        .then(
            () => true,
            () => false,
        );

    await activePane(tab1).getByTestId('message-input').pressSequentially('hello');
    await expect(activePane(bob).getByTestId('typing')).toHaveText('Alice is typing...');
    await expect(activePane(tab1).getByTestId('typing')).toHaveText('');
    await expect(activePane(tab2).getByTestId('typing')).toHaveText('');
    await expect(activePane(bob).getByTestId('typing')).toHaveText('');
    expect(await tab2Shown).toBe(false);
});

test('a guest and a signed-in user chat together', async ({ openGuest, openUser }) => {
    const guest = await openGuest();
    const alice = await openUser('Alice');
    const room = uniqueRoom('news');
    await joinPublic(guest.page, room);
    await joinPublic(alice.page, room);

    await send(guest.page, 'from the guest');
    await expectSeenOnce(guest.page, [guest.page, alice.page], 'broadcast', 'from the guest');
    await send(alice.page, 'from Alice');
    await expectSeenOnce(alice.page, [guest.page, alice.page], 'broadcast', 'from Alice');

    await expect(guest.page.locator('[data-testid=chat][data-mode=public]')).toBeVisible();
    await expect(alice.page.locator('[data-testid=chat][data-mode=full]')).toBeVisible();
    await expect(alice.page.getByTestId('online-count')).toHaveText('1');
});

test('everyone in a three-person room gets every message once', async ({ openUser }) => {
    const alice = await openUser('Alice');
    const bob = await openUser('Bob');
    const carol = await openUser('Carol');
    const room = uniqueRoom('room');
    const count = (page: typeof alice.page) => activePane(page).getByTestId('member-count');

    await joinPrivate(alice.page, room);
    await waitForPresence(alice.page, 1);
    await joinPrivate(bob.page, room);
    await expect(count(alice.page)).toHaveText('2', { timeout: PRESENCE_SYNC });
    await joinPrivate(carol.page, room);
    for (const { page } of [alice, bob, carol]) await expect(count(page)).toHaveText('3', { timeout: PRESENCE_SYNC });

    const pages = [alice.page, bob.page, carol.page];
    await send(alice.page, 'hi from Alice');
    await expectSeenOnce(alice.page, pages, 'user', 'Alice: hi from Alice');
    await send(carol.page, 'hi from Carol');
    await expectSeenOnce(carol.page, pages, 'user', 'Carol: hi from Carol');

    await leave(carol.page);
    await expect(messages(alice.page, 'status', 'Carol left the room')).toHaveCount(1);
    await expect(count(alice.page)).toHaveText('2');
    await leave(bob.page);
    await expect(messages(alice.page, 'status', 'Bob left the room')).toHaveCount(1);
    await expect(count(alice.page)).toHaveText('1');
});

test('a signed-in user sends a message to the others through the server', async ({ app, openUser }) => {
    const { pages, privateRoom, show } = await aliceInTwoTabsAndBob(openUser);
    const [tab1, tab2, bob] = pages;
    await show(privateRoom);

    const viaServer = activePane(tab1).getByTestId('send-via-server');
    await expect(viaServer).not.toBeChecked();
    await viaServer.check();

    // The request carries tab 1's socket id (so Laravel leaves that connection out) and asks for "to others".
    const request = tab1.waitForRequest((r) => r.url().endsWith('/api/private-event') && r.method() === 'POST');
    await send(tab1, 'via-server-1');
    const posted = await request;
    const socketId = (await tab1.getByTestId('socket-id').textContent()) ?? '';
    expect(socketId).not.toBe('');
    expect(socketId).not.toBe('—');
    expect(posted.headers()['x-socket-id']).toBe(socketId);
    expect(posted.postDataJSON().to_others).toBeTruthy();

    // The sender shows its own gray line once; the others, Alice's second tab included, get the bold broadcast once.
    await expect(messages(tab1, 'sent', 'via-server-1')).toHaveCount(1);
    await expect(messages(tab1, 'sent', 'via-server-1')).toHaveClass(new RegExp(`(^|\\s)${app.mutedTextClass}(\\s|$)`));
    await expect(messages(tab1, 'broadcast', 'via-server-1')).toHaveCount(0);
    await expect(activePane(tab1).getByTestId('message-input')).toHaveValue('');
    for (const page of [tab2, bob]) await expect(messages(page, 'broadcast', 'via-server-1')).toHaveCount(1);

    // One more message the same way, then every count again (a late duplicate would show by then).
    await expectSeenOnceAs(tab1, [tab2, bob], 'sent', 'broadcast', 'via-server-1');
});

test('a message that cannot be sent through the server is not shown and the draft is kept', async ({ openUser, allowConsoleErrors }) => {
    // The failed request is logged by the app and by the browser.
    allowConsoleErrors(/(HTTP|status) 500/, /Failed to load resource: .*status of 500/);
    const alice = await openUser('Alice');
    const room = uniqueRoom('room');
    await joinPrivate(alice.page, room);
    await activePane(alice.page).getByTestId('send-via-server').check();
    await alice.page.route('**/api/private-event', (route) => route.fulfill({ status: 500 }));

    await send(alice.page, 'will-fail');
    await expect(alice.page.getByTestId('dialog-message')).toHaveText('The message could not be sent, check the console for details.');
    await alice.page.getByTestId('dialog-confirm').click();
    await expect(messages(alice.page, 'sent', 'will-fail')).toHaveCount(0);
    await expect(messages(alice.page, 'broadcast', 'will-fail')).toHaveCount(0);
    await expect(activePane(alice.page).getByTestId('message-input')).toHaveValue('will-fail');
});

test('text typed while a message is sent through the server is kept', async ({ openUser }) => {
    const alice = await openUser('Alice');
    const room = uniqueRoom('room');
    await joinPrivate(alice.page, room);
    await activePane(alice.page).getByTestId('send-via-server').check();

    // Hold the request until A has typed the next message, then let it through to the server.
    let release = () => {};
    const held = new Promise<void>((resolve) => (release = resolve));
    await alice.page.route('**/api/private-event', async (route) => {
        await held;
        await route.continue();
    });
    const request = alice.page.waitForRequest((r) => r.url().endsWith('/api/private-event') && r.method() === 'POST');
    await send(alice.page, 'sent-first');
    await request;
    const input = activePane(alice.page).getByTestId('message-input');
    await input.fill('typed-meanwhile');
    release();

    await expect(messages(alice.page, 'sent', 'sent-first')).toHaveCount(1);
    await expect(input).toHaveValue('typed-meanwhile');
    await expect(messages(alice.page, 'sent', 'typed-meanwhile')).toHaveCount(0);
});
