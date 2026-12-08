import { test, expect, PRESENCE_SYNC, activePane, expectSeenOnce, joinPrivate, joinPublic, leave, messages, send, submitRoom, tab, uniqueRoom, waitForPresence } from '../support/fixtures';

test('a signed-in user joins a private room and sees another member join', async ({ openUser }) => {
    const a = await openUser('Alice');
    const b = await openUser('Bob');
    const room = uniqueRoom('room');
    await joinPrivate(a.page, room);
    await waitForPresence(a.page, 1);
    await joinPrivate(b.page, room);

    await expect(messages(a.page, 'status', 'Bob joined the room')).toHaveCount(1);
    for (const { page } of [a, b]) {
        await expect(activePane(page).getByTestId('member-count')).toHaveText('2', { timeout: PRESENCE_SYNC });
        const list = activePane(page).locator('[data-testid=member-list] li');
        await expect(list.filter({ hasText: 'Alice' })).toHaveCount(1);
        await expect(list.filter({ hasText: 'Bob' })).toHaveCount(1);
    }
});

test('a second member sees my messages in a private room', async ({ openUser }) => {
    const a = await openUser('Alice');
    const b = await openUser('Bob');
    const room = uniqueRoom('room');
    await joinPrivate(a.page, room);
    await joinPrivate(b.page, room);
    await expect(activePane(a.page).getByTestId('member-count')).toHaveText('2', { timeout: PRESENCE_SYNC });

    await send(a.page, 'first');
    await send(a.page, 'second');
    await expectSeenOnce(a.page, [a.page, b.page], 'user', 'Alice: first', 'Alice: second');

    await send(b.page, 'reply');
    await expectSeenOnce(b.page, [a.page, b.page], 'user', 'Bob: reply');
});

test('a signed-in user leaves a private room', async ({ openUser }) => {
    const a = await openUser('Alice');
    const b = await openUser('Bob');
    const privateRoom = uniqueRoom('room');
    const publicRoom = uniqueRoom('news');
    for (const { page } of [a, b]) {
        await joinPrivate(page, privateRoom);
        await joinPublic(page, publicRoom);
    }
    await expect(tab(a.page, privateRoom, 'private')).toHaveCount(1);

    await tab(a.page, privateRoom, 'private').click();
    await tab(b.page, privateRoom, 'private').click();
    await expect(activePane(b.page).getByTestId('member-count')).toHaveText('2', { timeout: PRESENCE_SYNC });
    await leave(a.page);

    await expect(messages(b.page, 'status', 'Alice left the room')).toHaveCount(1);
    await expect(activePane(b.page).getByTestId('member-count')).toHaveText('1');
    await expect(activePane(b.page).locator('[data-testid=member-list] li').filter({ hasText: 'Alice' })).toHaveCount(0);
    await expect(tab(a.page, privateRoom, 'private')).toHaveCount(0);
    await expect(a.page.getByTestId('online-count')).toHaveText('2');
    await expect(b.page.getByTestId('online-count')).toHaveText('2');
    await expect(a.page.getByTestId('connection-status')).toHaveText('connected');

    await tab(b.page, publicRoom, 'public').click();
    await tab(a.page, publicRoom, 'public').click();
    await send(b.page, 'still here');
    await expectSeenOnce(b.page, [a.page], 'broadcast', 'still here');
    await send(a.page, 'me too');
    await expectSeenOnce(a.page, [a.page, b.page], 'broadcast', 'me too');
});

// Fails until ably-js waits for a pending detach before attaching (spec RTL4h): https://github.com/ably/ably-pubsub-js/issues/361
test.fixme('a signed-in user leaves a private room and joins it again', { annotation: { type: 'issue', description: 'https://github.com/ably/ably-pubsub-js/issues/361' } }, async ({ openUser }) => {
    const a = await openUser('Alice');
    const b = await openUser('Bob');
    const room = uniqueRoom('room');
    await joinPrivate(a.page, room);
    await waitForPresence(a.page, 1);
    await joinPrivate(b.page, room);
    await expect(activePane(b.page).getByTestId('member-count')).toHaveText('2', { timeout: PRESENCE_SYNC });

    await leave(a.page);
    await joinPrivate(a.page, room);

    await expect(messages(b.page, 'status', 'Alice left the room')).toHaveCount(1);
    await expect(messages(b.page, 'status', 'Alice joined the room')).toHaveCount(1);
    for (const { page } of [a, b]) await expect(activePane(page).getByTestId('member-count')).toHaveText('2', { timeout: PRESENCE_SYNC });
    await expect(activePane(b.page).locator('[data-testid=member-list] li').filter({ hasText: 'Alice' })).toHaveCount(1);

    await send(a.page, 'back again');
    await expectSeenOnce(a.page, [a.page, b.page], 'user', 'Alice: back again');
    await send(b.page, 'welcome back');
    await expectSeenOnce(b.page, [a.page, b.page], 'user', 'Bob: welcome back');
});

test('a user signs out and signs in as someone else in the same tab', async ({ openUser, createUser, login, logout }) => {
    const a = await openUser('Alice');
    const b = await openUser('Bob');
    const room = uniqueRoom('room');
    await joinPrivate(a.page, room);
    await joinPrivate(b.page, room);
    await expect(activePane(b.page).getByTestId('member-count')).toHaveText('2', { timeout: PRESENCE_SYNC });

    await logout(a.page);
    await expect(messages(b.page, 'status', 'Alice left the room')).toHaveCount(1);
    await expect(activePane(b.page).getByTestId('member-count')).toHaveText('1');
    await expect(b.page.getByTestId('online-count')).toHaveText('1');
    await expect(a.page.getByTestId('connection-status')).toHaveText('connected', { timeout: 10_000 });

    await login(a.page, createUser('Carol'));
    await joinPrivate(a.page, room);
    await expect(messages(b.page, 'status', 'Carol joined the room')).toHaveCount(1);
    const list = activePane(b.page).locator('[data-testid=member-list] li');
    await expect(list.filter({ hasText: 'Bob' })).toHaveCount(1);
    await expect(list.filter({ hasText: 'Carol' })).toHaveCount(1);
    await expect(list.filter({ hasText: 'Alice' })).toHaveCount(0);
    await expect(activePane(b.page).getByTestId('member-count')).toHaveText('2', { timeout: PRESENCE_SYNC });
    await expect(b.page.getByTestId('online-count')).toHaveText('2');

    // Carol's own view: only the room she joined, with Bob and herself, and no trace of Alice.
    await expect(tab(a.page, room)).toHaveCount(1);
    const carolsList = activePane(a.page).locator('[data-testid=member-list] li');
    await expect(activePane(a.page).getByTestId('member-count')).toHaveText('2', { timeout: PRESENCE_SYNC });
    await expect(carolsList.filter({ hasText: 'Bob' })).toHaveCount(1);
    await expect(carolsList.filter({ hasText: 'Carol' })).toHaveCount(1);
    await expect(carolsList.filter({ hasText: 'Alice' })).toHaveCount(0);
});

test('a signed-in user opens the same account in two tabs', async ({ openUser }) => {
    const a = await openUser('Alice');
    const secondTab = await a.openTab();
    const b = await openUser('Bob');
    const room = uniqueRoom('room');
    await joinPrivate(b.page, room);
    await waitForPresence(b.page, 1);
    await joinPrivate(a.page, room);
    await joinPrivate(secondTab, room);

    const list = activePane(b.page).locator('[data-testid=member-list] li');
    await expect(activePane(b.page).getByTestId('member-count')).toHaveText('2', { timeout: PRESENCE_SYNC });
    await expect(list.filter({ hasText: 'Alice' })).toHaveCount(1);
    await expect(b.page.getByTestId('online-count')).toHaveText('2');

    await leave(a.page);
    await expect(tab(a.page, room)).toHaveCount(0);
    // Alice's other tab is still in the room: it sends a message, and once Bob has it, a departure from the first tab would have arrived too.
    await send(secondTab, 'still here');
    await expectSeenOnce(secondTab, [secondTab, b.page], 'user', 'Alice: still here');
    await expect(list.filter({ hasText: 'Alice' })).toHaveCount(1);
    await expect(activePane(b.page).getByTestId('member-count')).toHaveText('2');
});

test("a signed-in user is told the room-name format for a room they can't join", async ({ openUser, allowConsoleErrors }) => {
    // The broadcaster refuses these two names, so the browser logs the denied authorization.
    allowConsoleErrors(/403 \(Forbidden\).*\/broadcasting\/auth/, /HTTP 403: Access denied.*private:(lobby|room-online)/);
    const { page } = await openUser('Alice');
    for (const room of ['lobby', 'room-online']) {
        await submitRoom(page, 'private', room);
        await expect(page.getByTestId('dialog-message')).toHaveText(
            'Please enter room name in the format room-1, room-2, room-3 etc. Other rooms are not accessible',
        );
        await page.getByTestId('dialog-confirm').click();
        await expect(page.getByTestId('dialog')).toBeHidden();
        await expect(page.locator('[data-testid=tab][data-type=private]')).toHaveCount(0);
    }
    await expect(page.getByTestId('connection-status')).toHaveText('connected');

    // The page still works: a valid room name joins.
    await joinPrivate(page, uniqueRoom('room'));
    await expect(page.locator('[data-testid=tab][data-type=private]')).toHaveCount(1);
});
