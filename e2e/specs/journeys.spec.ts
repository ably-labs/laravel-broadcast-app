import { test, expect, PRESENCE_SYNC, type Session, activePane, expectSeenOnce, joinPrivate, joinPublic, leave, messages, send, tab, uniqueRoom, waitForPresence } from '../support/fixtures';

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
