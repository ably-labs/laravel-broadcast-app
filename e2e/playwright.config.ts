import { defineConfig } from '@playwright/test';
import { appNames, dirFor, loadApp, php, urlFor } from './support/apps.ts';
import type { TestOptions } from './support/fixtures.ts';

const apps = await Promise.all(appNames().map(loadApp));

export default defineConfig<TestOptions>({
    testDir: './specs',
    workers: 1,
    retries: process.env.CI ? 2 : 0,
    timeout: 60_000,
    expect: { timeout: 15_000 },
    reporter: [['list'], ['html', { open: 'never' }]],
    use: {
        trace: process.env.CI ? 'on-first-retry' : 'retain-on-failure',
        screenshot: 'only-on-failure',
    },
    projects: apps.map((app) => ({ name: app.name, use: { app, baseURL: urlFor(app) } })),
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
