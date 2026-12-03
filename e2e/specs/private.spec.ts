import { test, expect, activePane, expectSeenOnce, joinPrivate, joinPublic, leave, messages, send, submitRoom, tab, uniqueRoom, waitForPresence } from '../support/fixtures';

test('a signed-in user joins a private room and sees another member join', async ({ openUser }) => {
    const a = await openUser('Alice');
    const b = await openUser('Bob');
    const room = uniqueRoom('room');
    await joinPrivate(a.page, room);
    await waitForPresence(a.page);
    await joinPrivate(b.page, room);

    await expect(messages(a.page, 'status', 'Bob joined the room')).toHaveCount(1);
    for (const { page } of [a, b]) {
        await expect(activePane(page).getByTestId('member-count')).toHaveText('2');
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
    await expect(activePane(a.page).getByTestId('member-count')).toHaveText('2');

    await send(a.page, 'first');
    await send(a.page, 'second');
    await expectSeenOnce(a.page, [a.page, b.page], 'user', 'Alice: first', 'Alice: second');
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
    await expect(activePane(b.page).getByTestId('member-count')).toHaveText('2');
    await leave(a.page);

    await expect(messages(b.page, 'status', 'Alice left the room')).toHaveCount(1);
    await expect(activePane(b.page).getByTestId('member-count')).toHaveText('1');
    await expect(tab(a.page, privateRoom, 'private')).toHaveCount(0);

    await tab(b.page, publicRoom, 'public').click();
    await tab(a.page, publicRoom, 'public').click();
    await send(b.page, 'still here');
    await expectSeenOnce(b.page, [a.page], 'broadcast', 'still here');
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
});
