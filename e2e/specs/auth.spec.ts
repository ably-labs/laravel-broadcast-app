import { test, expect } from '../support/fixtures.ts';

test('a registered user signs in', async ({ openGuest, createUser, login, app }) => {
    const { page } = await openGuest();
    await login(page, createUser('Alice'));
    await expect(page).toHaveURL((url) => url.pathname === app.chatPath);
    await expect(page.locator('[data-testid=chat][data-mode=full]')).toBeVisible();
    await expect(page.getByTestId('connection-status')).toHaveText('connected');
    await expect(page.getByTestId('online-count')).toHaveText('1');
});

test('the online count drops when another user signs out', async ({ openUser, logout }) => {
    const a = await openUser('Alice');
    const b = await openUser('Bob');
    await expect(a.page.getByTestId('online-count')).toHaveText('2');

    await logout(b.page);
    await expect(a.page.getByTestId('online-count')).toHaveText('1');
    await expect(b.page).toHaveURL((url) => url.pathname === '/');
    await expect(b.page.locator('[data-testid=chat][data-mode=public]')).toBeVisible();
    await expect(b.page.getByTestId('connection-status')).toHaveText('connected');
    await expect(b.page.getByTestId('online-count')).toHaveCount(0);
    await expect(a.page.getByTestId('connection-status')).toHaveText('connected');
});
