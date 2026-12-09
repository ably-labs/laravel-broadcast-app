import { test, expect, onlineRow, uniqueUser } from '../support/fixtures';

// Only the starter-kit apps move between pages without a page load, so playwright.config.ts leaves this file out for
// an app with a single signed-in page.

// Fails until ably-js waits for a pending detach before attaching (spec RTL4h): https://github.com/ably/ably-pubsub-js/issues/361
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
