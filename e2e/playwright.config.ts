import { defineConfig } from '@playwright/test';
import { appNames, dirFor, loadApp, php, urlFor } from './support/apps.ts';
import type { TestOptions } from './support/fixtures.ts';

const apps = await Promise.all(appNames().map(loadApp));

export default defineConfig<TestOptions>({
    testDir: './specs',
    workers: 1,
    // On CI a test that passes on a retry passes the run but is reported as flaky: the github
    // reporter adds a warning annotation with its name, so flakes stay visible.
    retries: process.env.CI ? 2 : 0,
    timeout: 60_000,
    // Delivery takes about a second, so 5 s leaves room for a slow CI machine. Waits that include a fresh
    // connection or a token-authenticated channel attach set 10 s themselves (see support/fixtures.ts).
    expect: { timeout: 5_000 },
    reporter: [['list'], ['html', { open: 'never' }], ...(process.env.CI ? [['github'] as const] : [])],
    use: {
        trace: process.env.CI ? 'on-first-retry' : 'retain-on-failure',
        screenshot: 'only-on-failure',
        // E2E_SLOWMO=500 slows every browser action by 500 ms, which is handy for a demo with --headed or the UI.
        launchOptions: { slowMo: Number(process.env.E2E_SLOWMO) || 0 },
    },
    projects: apps.map((app) => ({
        name: app.name,
        use: { app, baseURL: urlFor(app) },
        testIgnore: [
            // The navigation journey moves between two signed-in pages, so an app with one (Blade) does not register it
            ...(app.signedInPaths.length > 1 ? [] : ['**/navigation.spec.ts']),
            // Only an app that renders on the server (not Blade) has server-rendered pages to check
            ...(app.ssr ? [] : ['**/ssr.spec.ts']),
        ],
    })),
    // The server starts before any setup code runs, so run.mjs creates the sandbox key first and
    // passes it through the environment. A server that is already running is never reused: it
    // could be somebody's development server with a real key.
    webServer: apps
        .filter((app) => app.name === process.env.E2E_APP)
        .map((app) => ({
            command: `${php} artisan serve --no-reload --host=127.0.0.1 --port=${app.port}`,
            cwd: dirFor(app),
            url: `${urlFor(app)}/up`,
            reuseExistingServer: false,
            timeout: 120_000,
            stdout: 'pipe',
            stderr: 'pipe',
        })),
});
