import { test, expect, onlineRow, uniqueUser } from '../support/fixtures.ts';

// Only the starter-kit apps move between pages without a page load, so playwright.config.ts leaves this file out for
// an app with a single signed-in page.

// Fails until ably-js waits for a pending detach before attaching (spec RTL4h): https://github.com/ably/ably-pubsub-js/issues/361
// The Online count and list are right on both arrivals on the dashboard. The test only fails because ably-js logs a
// detach error (90001, an attach while the channel is still detaching) when the layout's Online channel is left and
// attached again during the round trip.
test.fixme('a signed-in user goes from Welcome to the dashboard, back to Welcome, and to the dashboard again, and still sees who is online', { annotation: { type: 'issue', description: 'https://github.com/ably/ably-pubsub-js/issues/361' } }, async ({ app, openUser }) => {
    const alice = await openUser(uniqueUser('Alice'));
    const bob = await openUser(uniqueUser('Bob'));
    const [welcome, dashboard] = app.signedInPaths;
    const onPath = (path: string) => bob.page.waitForURL((url) => url.pathname === path);
    const seesAlice = async () => {
        await expect(bob.page.getByTestId('online-count')).toHaveText('2');
        await expect(onlineRow(bob.page, alice.user!.name)).toHaveCount(1);
    };

    await bob.page.goto(welcome);
    for (let visit = 0; visit < 2; visit++) {
        // The Dashboard link on Welcome and the browser's back button never reload the app.
        await bob.page.locator(`a[href$="${dashboard}"]`).first().click();
        await onPath(dashboard);
        await seesAlice();
        await bob.page.goBack();
        await onPath(welcome);
    }
});

// ably-js logs the 40102 of the switch as console warnings (https://github.com/ably-forks/laravel-echo/blob/89d773c954a18218ab4c1084dea6afa887347761/UPDATING.md#ablys-console-lines-during-a-login-or-user-switch),
// which the console guard ignores. A 40102 that reaches an error() callback is logged with console.error, so it fails this test.
test('a guest on the Welcome page signs in with its Log in link and stays connected as the user without a reload', async ({ app, openUser, openGuest, createUser }) => {
    const bob = await openUser(uniqueUser('Bob'));
    const aliceUser = createUser(uniqueUser('Alice'));
    const alice = await openGuest('Alice');
    // The page is still the one the guest loaded: a page load would end the Ably connection instead of switching it.
    await alice.page.evaluate(() => ((window as any).keptAcrossSignIn = true));

    await alice.page.getByRole('link', { name: 'Log in' }).click();
    await alice.page.waitForURL((url) => url.pathname === '/login');
    await alice.page.locator(app.login.email).fill(aliceUser.email);
    await alice.page.locator(app.login.password).fill(aliceUser.password);
    await alice.page.locator(app.login.submit).click();
    await alice.page.waitForURL((url) => url.pathname === app.chatPath);

    expect(await alice.page.evaluate(() => (window as any).keptAcrossSignIn)).toBe(true);
    await expect(alice.page.getByTestId('connection-status')).toHaveText('connected', { timeout: 10_000 });
    // Bob sees Alice once, under her own name, and no guest entry.
    await expect(bob.page.getByTestId('online-count')).toHaveText('2', { timeout: 10_000 });
    await expect(onlineRow(bob.page, aliceUser.name)).toHaveCount(1);
});
