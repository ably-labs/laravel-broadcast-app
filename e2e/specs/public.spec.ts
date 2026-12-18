import { test, expect, activePane, expectSeenOnce, joinPublic, leave, send, tab, uniqueRoom } from '../support/fixtures.ts';

test('a guest broadcasts to a public room', async ({ openGuest }) => {
    const a = await openGuest();
    const b = await openGuest();
    const room = uniqueRoom('news');
    await joinPublic(a.page, room);
    await joinPublic(b.page, room);
    await expect(tab(a.page, room, 'public')).toHaveCount(1);
    await expect(tab(b.page, room, 'public')).toHaveCount(1);

    await send(a.page, 'first');
    await send(a.page, 'second');
    await expectSeenOnce(a.page, [a.page, b.page], 'broadcast', 'first', 'second');

    await send(b.page, 'reply');
    await expectSeenOnce(b.page, [a.page, b.page], 'broadcast', 'reply');
});

test('a guest re-joins a public room they are already in', async ({ openGuest }) => {
    const a = await openGuest();
    const b = await openGuest();
    const room = uniqueRoom('news');
    await joinPublic(a.page, room);
    await joinPublic(b.page, room);
    await send(a.page, 'before');
    await expectSeenOnce(a.page, [b.page], 'broadcast', 'before');

    await joinPublic(a.page, room);
    await expect(tab(a.page, room)).toHaveCount(1);
    await expect(tab(a.page, room)).toHaveAttribute('aria-selected', 'true');

    await send(a.page, 'after');
    await expectSeenOnce(a.page, [a.page, b.page], 'broadcast', 'before', 'after');

    await send(b.page, 'reply');
    await expectSeenOnce(b.page, [a.page, b.page], 'broadcast', 'reply');
});

// Fails until ably-js waits for a pending detach before attaching (spec RTL4h): https://github.com/ably/ably-pubsub-js/issues/361
test.fixme('a guest leaves a public room and joins it again', { annotation: { type: 'issue', description: 'https://github.com/ably/ably-pubsub-js/issues/361' } }, async ({ openGuest }) => {
    const a = await openGuest();
    const b = await openGuest();
    const room = uniqueRoom('news');
    await joinPublic(a.page, room);
    await joinPublic(b.page, room);

    await leave(a.page);
    await expect(tab(a.page, room)).toHaveCount(0);
    await joinPublic(a.page, room);

    await send(b.page, 'one');
    await send(b.page, 'two');
    await expectSeenOnce(b.page, [a.page, b.page], 'broadcast', 'one', 'two');

    await send(a.page, 'back again');
    await expectSeenOnce(a.page, [a.page, b.page], 'broadcast', 'back again');
});

test('a guest who tries to join a private room is invited to register', async ({ openGuest }) => {
    const { page } = await openGuest();
    await page.getByTestId('join-private').click();
    await expect(page.getByTestId('dialog-message')).toHaveText('You are a guest user, please sign up for joining private channels.');
    await page.getByTestId('dialog-confirm').click();
    await expect(page).toHaveURL(/\/register$/);
});

test('each room tab keeps its own draft and messages', async ({ openGuest }) => {
    const { page } = await openGuest();
    const [one, two] = [uniqueRoom('news'), uniqueRoom('news')];
    await joinPublic(page, one);
    await send(page, 'only in the first room');
    await joinPublic(page, two);
    await activePane(page).getByTestId('message-input').fill('draft two');
    await expect(activePane(page).getByText('only in the first room')).toHaveCount(0);

    await tab(page, one).click();
    await expect(tab(page, one)).toHaveAttribute('aria-selected', 'true');
    await expect(page.locator(`[data-testid=pane][data-room="${two}"]`)).toBeHidden();
    await expect(activePane(page).getByTestId('message-input')).toHaveValue('');
    await activePane(page).getByTestId('message-input').fill('draft one');

    await tab(page, two).click();
    await expect(tab(page, two)).toHaveAttribute('aria-selected', 'true');
    await expect(page.locator(`[data-testid=pane][data-room="${one}"]`)).toBeHidden();
    await expect(activePane(page).getByTestId('message-input')).toHaveValue('draft two');
    await tab(page, one).click();
    await expect(activePane(page).getByTestId('message-input')).toHaveValue('draft one');
    await expect(activePane(page).getByText('only in the first room')).toHaveCount(1);

    // Another guest broadcasts into the room whose pane is hidden: it shows there, and only there.
    const other = await openGuest();
    await joinPublic(other.page, two);
    await send(other.page, 'while you were away');
    await expect(page.locator(`[data-testid=pane][data-room="${two}"]`).getByText('while you were away')).toHaveCount(1);
    await expect(activePane(page).getByText('while you were away')).toHaveCount(0);
    await tab(page, two).click();
    await expect(activePane(page).getByText('while you were away')).toHaveCount(1);
    await tab(page, one).click();
    await expect(activePane(page).getByText('while you were away')).toHaveCount(0);
});
