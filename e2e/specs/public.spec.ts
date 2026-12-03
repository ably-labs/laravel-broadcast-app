import { test, expect, expectSeenOnce, joinPublic, leave, send, tab, uniqueRoom } from '../support/fixtures';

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
});

test('a guest leaves a public room and joins it again', async ({ openGuest }) => {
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
});

test('a guest who tries to join a private room is invited to register', async ({ openGuest }) => {
    const { page } = await openGuest();
    await page.getByTestId('join-private').click();
    await expect(page.getByTestId('dialog-message')).toHaveText('You are a guest user, please sign up for joining private channels.');
    await page.getByTestId('dialog-confirm').click();
    await expect(page).toHaveURL(/\/register$/);
});
