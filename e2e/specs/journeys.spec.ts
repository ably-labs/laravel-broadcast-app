import { test, expect, PRESENCE_SYNC, type Session, activePane, expectSeenOnce, expectSeenOnceAs, inviteButton, inviteState, joinPrivate, joinPublic, leave, messages, onlineRow, send, tab, toasts, uniqueRoom, uniqueUser, waitForInviteChannel, waitForPresence } from '../support/fixtures.ts';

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

test('a signed-in user invites someone on another page, who joins the room from the toast', async ({ app, openUser }) => {
    const alice = await openUser(uniqueUser('Alice'));
    const bob = await openUser(uniqueUser('Bob'));
    const bobAway = await bob.openTab(app.awayPath);
    for (const page of [bob.page, bobAway]) await waitForInviteChannel(page);
    const [aliceName, bobName] = [alice.user!.name, bob.user!.name];
    const [room, secondRoom] = [uniqueRoom('room'), uniqueRoom('room')];
    const invitation = (inRoom: string) => `${aliceName} invited you to ${inRoom}`;

    await joinPrivate(alice.page, room);
    await waitForPresence(alice.page, 1);
    await expect(onlineRow(alice.page, bobName)).toHaveCount(1);
    await expect(inviteButton(alice.page, bobName)).toHaveCount(1);
    await inviteButton(alice.page, bobName).click();

    // The button and the status line confirm it, and every tab of Bob shows one toast; Alice shows none.
    await expect(inviteButton(alice.page, bobName)).toHaveText('Invited');
    await expect(alice.page.getByTestId('invite-status')).toHaveText(`Invited ${bobName} to ${room}`);
    for (const page of [bob.page, bobAway]) await expect(toasts(page, invitation(room))).toHaveCount(1);
    await expect(toasts(alice.page)).toHaveCount(0);

    // Join opens the room on that tab and closes its toast; Bob's other tab keeps its own.
    await toasts(bobAway).getByTestId('invite-join').click();
    await expect(tab(bobAway, room, 'private')).toHaveAttribute('aria-selected', 'true');
    await expect(toasts(bobAway)).toHaveCount(0);
    await expect(toasts(bob.page, invitation(room))).toHaveCount(1);

    // Alice sees Bob in the room, and his row no longer offers an invite.
    await waitForPresence(alice.page, 2);
    await expect(onlineRow(alice.page, bobName).getByTestId('in-room')).toHaveText(`in ${room}`);
    await expect(inviteButton(alice.page, bobName)).toHaveCount(0);

    // A second invite shows once on each tab (a late duplicate of the first would already be there).
    await joinPrivate(alice.page, secondRoom);
    await waitForPresence(alice.page, 1);
    await inviteButton(alice.page, bobName).click();
    await expect(toasts(bob.page, invitation(secondRoom))).toHaveCount(1);
    await expect(toasts(bob.page)).toHaveCount(2);
    await expect(toasts(bobAway, invitation(secondRoom))).toHaveCount(1);
    await expect(toasts(bobAway)).toHaveCount(1);
});

test('the Online list offers Invite only for others not in the room', async ({ openUser }) => {
    const alice = await openUser(uniqueUser('Alice'));
    const aliceTab2 = await alice.openTab();
    const bob = await openUser(uniqueUser('Bob'));
    const bobTab2 = await bob.openTab();
    const [aliceName, bobName] = [alice.user!.name, bob.user!.name];
    const [room, publicRoom] = [uniqueRoom('room'), uniqueRoom('news')];
    for (const page of [alice.page, aliceTab2]) await expect(onlineRow(page, bobName)).toHaveCount(1);

    // With no private room open, the list names people and says what to do.
    await expect(inviteButton(alice.page, bobName)).toHaveCount(0);
    await expect(alice.page.getByTestId('invite-hint')).toHaveText('Open a private room to invite someone.');

    // In a private room: one row for Bob, although he has two tabs, with one Invite button. Alice is not listed.
    await joinPrivate(alice.page, room);
    await waitForPresence(alice.page, 1);
    await expect(onlineRow(alice.page, bobName)).toHaveCount(1);
    await expect(inviteButton(alice.page, bobName)).toHaveCount(1);
    await expect(onlineRow(alice.page, aliceName)).toHaveCount(0);

    // Bob joins the room in one tab: his row says so, without a button.
    await joinPrivate(bob.page, room);
    await expect(onlineRow(alice.page, bobName).getByTestId('in-room')).toHaveText(`in ${room}`);
    await expect(inviteButton(alice.page, bobName)).toHaveCount(0);

    // He leaves again: the button returns.
    await waitForPresence(bob.page, 2);
    await leave(bob.page);
    await expect(inviteButton(alice.page, bobName)).toHaveCount(1);

    // Alice's other tab joins the same room: neither of her tabs ever lists Alice.
    await joinPrivate(aliceTab2, room);
    await waitForPresence(aliceTab2, 1);
    for (const page of [alice.page, aliceTab2]) {
        await expect(onlineRow(page, aliceName)).toHaveCount(0);
        await expect(onlineRow(page, bobName)).toHaveCount(1);
    }
    await expect(bobTab2.getByTestId('online-user').filter({ hasText: aliceName })).toHaveCount(1);

    // A public room showing: no invites again.
    await joinPublic(alice.page, publicRoom);
    await expect(inviteButton(alice.page, bobName)).toHaveCount(0);
    await expect(alice.page.getByTestId('invite-hint')).toHaveText('Open a private room to invite someone.');
});

test('Do not disturb drops invites and does not queue them', async ({ openUser }) => {
    const alice = await openUser(uniqueUser('Alice'));
    const bob = await openUser(uniqueUser('Bob'));
    await waitForInviteChannel(bob.page);
    const [aliceName, bobName] = [alice.user!.name, bob.user!.name];
    const [roomA, roomB] = [uniqueRoom('room'), uniqueRoom('room')];
    for (const room of [roomA, roomB]) {
        await joinPrivate(alice.page, room);
        await waitForPresence(alice.page, 1);
    }

    await bob.page.getByTestId('dnd').check();
    await expect(inviteState(bob.page)).toHaveAttribute('data-state', 'dnd');

    // The request only says the invite was published; Bob's page logging it is the sign that it arrived (and was dropped).
    const arrived = bob.page.waitForEvent('console', (message) => message.text().includes('BroadcastNotificationCreated') && message.text().includes(roomA));
    await tab(alice.page, roomA).click();
    await inviteButton(alice.page, bobName).click();
    await arrived;
    await expect(toasts(bob.page)).toHaveCount(0);

    // With Do not disturb off again, the next invite shows, and the dropped one never does.
    await bob.page.getByTestId('dnd').uncheck();
    await expect(inviteState(bob.page)).toHaveAttribute('data-state', 'listening');
    await tab(alice.page, roomB).click();
    await inviteButton(alice.page, bobName).click();
    await expect(toasts(bob.page, `${aliceName} invited you to ${roomB}`)).toHaveCount(1);
    await expect(toasts(bob.page)).toHaveCount(1);
});

test('an invite that cannot be sent is reported', async ({ openUser, allowConsoleErrors }) => {
    // The failed request is logged by the app and by the browser.
    allowConsoleErrors(/(HTTP|status) 500/, /Failed to load resource: .*status of 500/);
    const alice = await openUser(uniqueUser('Alice'));
    const bob = await openUser(uniqueUser('Bob'));
    await waitForInviteChannel(bob.page);
    const [aliceName, bobName] = [alice.user!.name, bob.user!.name];
    const room = uniqueRoom('room');
    await joinPrivate(alice.page, room);
    await waitForPresence(alice.page, 1);
    await alice.page.route('**/api/room-invite', (route) => route.fulfill({ status: 500 }));

    await inviteButton(alice.page, bobName).click();
    await expect(alice.page.getByTestId('dialog-message')).toHaveText('The invitation could not be sent, check the console for details.');
    await alice.page.getByTestId('dialog-confirm').click();
    await expect(inviteButton(alice.page, bobName)).toHaveText('Invite');
    await expect(inviteButton(alice.page, bobName)).toBeEnabled();
    await expect(alice.page.getByTestId('invite-status')).not.toContainText('Invited');
    await expect(toasts(bob.page)).toHaveCount(0);

    // Once the request works again, the same invite goes through, and the failed one never reached Bob.
    await alice.page.unroute('**/api/room-invite');
    await inviteButton(alice.page, bobName).click();
    await expect(toasts(bob.page, `${aliceName} invited you to ${room}`)).toHaveCount(1);
    await expect(toasts(bob.page)).toHaveCount(1);
});

test('an invite reaches someone who has moved between pages', async ({ app, openUser, logout }) => {
    const alice = await openUser(uniqueUser('Alice'));
    const bob = await openUser(uniqueUser('Bob'));
    const [aliceName, bobName] = [alice.user!.name, bob.user!.name];
    const room = uniqueRoom('room');
    const userChannelRequests = (from: number) => bob.authChannels.slice(from).filter((channel) => /App\.Models\.User\./.test(channel));
    const onPath = (path: string) => bob.page.waitForURL((url) => url.pathname === path);

    // Bob loads the first page and moves on to the others through their links, which never reloads the app: one
    // page load, so one user channel for the whole walk. (Going back to a page without the app layout and forward
    // again would also leave and re-attach the layout's Online channel, which runs into the known ably-js issue.)
    const [first, ...others] = app.signedInPaths;
    const before = bob.authChannels.length;
    await bob.page.goto(first);
    await waitForInviteChannel(bob.page);
    for (const path of others) {
        const link = bob.page.locator(`a[href$="${path}"]`).first();
        // The settings link is in the user menu
        if (!(await link.isVisible())) await bob.page.locator(app.logout[0]).click();
        await link.click();
        await onPath(path);
    }
    await waitForInviteChannel(bob.page);
    expect(userChannelRequests(before)).toHaveLength(1);

    // Alice invites him from her Online list; he sees the toast once, and Join opens the room.
    await joinPrivate(alice.page, room);
    await waitForPresence(alice.page, 1);
    await inviteButton(alice.page, bobName).click();
    await expect(toasts(bob.page, `${aliceName} invited you to ${room}`)).toHaveCount(1);
    await expect(toasts(bob.page)).toHaveCount(1);
    await toasts(bob.page).getByTestId('invite-join').click();
    await expect(tab(bob.page, room, 'private')).toHaveAttribute('aria-selected', 'true');
    await expect(toasts(bob.page)).toHaveCount(0);
    await waitForPresence(alice.page, 2);

    // Bob signs out: his row disappears for Alice, so she cannot invite him, and his page offers no invites any more.
    await logout(bob.page);
    await expect(onlineRow(alice.page, bobName)).toHaveCount(0);
    await expect(inviteState(bob.page)).toHaveCount(0);
    await expect(bob.page.getByTestId('online-panel')).toHaveCount(0);
    await expect(toasts(bob.page)).toHaveCount(0);
    expect(userChannelRequests(before)).toHaveLength(1);
});

test('a guest sees no Online list and opens no user channel', async ({ openGuest, openUser }) => {
    const guest = await openGuest('guest');
    await joinPublic(guest.page, uniqueRoom('news'));
    const alice = await openUser(uniqueUser('Alice'));
    await waitForInviteChannel(alice.page);

    expect(guest.authChannels.filter((channel) => /App\.Models\.User\./.test(channel))).toEqual([]);
    for (const id of ['online-panel', 'online-list', 'dnd', 'invite-state']) await expect(guest.page.getByTestId(id)).toHaveCount(0);

    // Alice asked for her own user channel only, and her page shows the list.
    const userChannels = alice.authChannels.filter((channel) => /App\.Models\.User\./.test(channel));
    expect(userChannels.length).toBeGreaterThan(0);
    for (const channel of userChannels) expect(channel).toMatch(/^private:App\.Models\.User\.\d+$/);
    await expect(alice.page.getByTestId('online-panel')).toHaveCount(1);
});
