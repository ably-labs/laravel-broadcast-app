import type { APIRequestContext, Page } from '@playwright/test';
import { spawnSync } from 'node:child_process';
import { dirFor, php, ssrUrl, type App } from '../support/apps.ts';
import { test, expect } from '../support/fixtures.ts';

// Server-side rendering in the starter-kit apps (playwright.config.ts leaves this file out for an app without it).
// run.mjs builds the server bundle, starts the Inertia renderer and sets INERTIA_SSR_THROW_ON_ERROR=true, so a
// page whose server render throws answers with an error instead of falling back to rendering in the browser.
// Echo is configured in the browser only, and the row with the connection status, the Online count and the
// invite switch renders after mount (Inertia's WhenMounted), so none of it is in the server's HTML.

const appRoot = '<div data-server-rendered="true" id="app">';

/** The markup the server rendered into the app's root element; fails when the page was not rendered on the server. */
async function serverMarkup(request: APIRequestContext, path: string): Promise<string> {
    const response = await request.get(path);
    expect(response.status(), `GET ${path}`).toBe(200);
    const html = await response.text();
    // Without a server render (no renderer, or no server bundle) the root element is empty and has no marker.
    expect(html, `server-rendered root on ${path}`).toContain(appRoot);
    const markup = html.slice(html.indexOf(appRoot) + appRoot.length);
    expect(markup, `Echo row left out of the server render of ${path}`).not.toContain('data-testid="connection-status"');
    expect(markup).not.toContain('data-testid="online-count"');
    return markup;
}

/** What Inertia's own gateway does with a page: `rendered` with the body for a render, `failed` with the error type for an SsrException, `null` when it fell back to the browser. */
function dispatchToRenderer(app: App, page: object) {
    const encoded = Buffer.from(JSON.stringify(page)).toString('base64');
    const code = `
        try {
            $response = app(\\Inertia\\Ssr\\Gateway::class)->dispatch(json_decode(base64_decode('${encoded}'), true));
            echo json_encode($response === null ? null : ['rendered' => $response->body]);
        } catch (\\Inertia\\Ssr\\SsrException $e) {
            echo json_encode(['failed' => $e->type()?->value, 'message' => $e->getMessage()]);
        }`;
    const result = spawnSync(php, ['artisan', 'tinker', '--execute', code], { cwd: dirFor(app), env: process.env, encoding: 'utf8' });
    expect(result.status, result.stderr).toBe(0);
    return JSON.parse(result.stdout.trim()) as { rendered?: string; failed?: string; message?: string } | null;
}

// React's production build reports a mismatch as an uncaught error with a code (418: the HTML did not match,
// 423: an error while hydrating, 425: text did not match); Vue logs an error or a warning (its production build
// leaves out the details) and Svelte a warning (https://svelte.dev/e/hydration_mismatch).
const hydrationProblem = /hydrat|react\.dev\/errors\/(418|423|425)\b/i;

/** Collects what a framework reports for a hydration mismatch: console warnings and errors, and uncaught errors. */
function watchHydration(page: Page): string[] {
    const reported: string[] = [];
    page.on('console', (message) => {
        if (['warning', 'error'].includes(message.type()) && hydrationProblem.test(message.text())) reported.push(message.text());
    });
    page.on('pageerror', (error) => {
        if (hydrationProblem.test(error.message)) reported.push(error.message);
    });
    return reported;
}

/** A full page load that ends once the page has hydrated: the connection status renders after mount (https://inertiajs.com/docs/v3/advanced/server-side-rendering#client-only-components). */
async function load(page: Page, path: string) {
    await page.goto(path);
    await expect(page.getByTestId('connection-status')).toHaveText('connected', { timeout: 10_000 });
}

test('a guest gets server-rendered pages, and a failing server render is not hidden', async ({ app, request }) => {
    const health = await request.get(`${ssrUrl}/health`);
    expect(health.ok(), 'the Inertia SSR server answers').toBe(true);

    const code = "echo json_encode(config('inertia.ssr'));";
    const result = spawnSync(php, ['artisan', 'tinker', '--execute', code], { cwd: dirFor(app), env: process.env, encoding: 'utf8' });
    expect(result.status, result.stderr).toBe(0);
    expect(JSON.parse(result.stdout.trim())).toMatchObject({ enabled: true, url: ssrUrl, throw_on_error: true });

    // With throw_on_error (https://inertiajs.com/docs/v3/advanced/server-side-rendering#throwing-on-error) a render the renderer
    // rejects throws instead of returning null for the browser to render. The control is the real page of GET /, so the gateway is known to reach the renderer.
    const home = await (await request.get('/')).text();
    const pageJson = /<script data-page="app" type="application\/json">(.*?)<\/script>/s.exec(home)?.[1];
    expect(pageJson, 'the page object in the HTML of /').toBeTruthy();
    const control = dispatchToRenderer(app, JSON.parse(pageJson!));
    expect(control?.rendered, 'the gateway renders the page of /').toContain('data-testid="chat"');
    const missing = dispatchToRenderer(app, { component: 'ssr-check/missing-page', props: {}, url: '/', version: '' });
    expect(missing?.failed, `a page the renderer cannot render must throw, got ${JSON.stringify(missing)}`).toBeTruthy();
    expect(missing?.failed, missing?.message).not.toBe('connection');

    expect(await serverMarkup(request, '/')).toContain('data-testid="chat" data-mode="public"');
    expect(await serverMarkup(request, '/login')).toContain('data-test="login-button"');
    expect(await serverMarkup(request, '/register')).toContain('data-test="register-user-button"');
});

test('a signed-in user gets server-rendered pages', async ({ app, openUser }) => {
    const { page } = await openUser('Alice');

    expect(await serverMarkup(page.request, '/')).toContain('data-testid="chat" data-mode="public"');
    expect(await serverMarkup(page.request, app.chatPath)).toContain('data-testid="chat" data-mode="full"');
    expect(await serverMarkup(page.request, '/settings/profile')).toContain('data-test="update-profile-button"');
});

test('a guest loads Welcome without a hydration mismatch', async ({ openGuest }) => {
    const { page } = await openGuest();
    const mismatches = watchHydration(page);

    await load(page, '/');
    await expect(page.locator('[data-testid=chat][data-mode=public]')).toBeVisible();
    expect(mismatches).toEqual([]);
});

// /settings/profile is left out: the starter kit's own DeleteUser renders a Button inside a DialogTrigger, which is
// a button inside a button, so the browser's parse of the server HTML never matches and Svelte reports a mismatch.
test('a signed-in user loads Welcome and the dashboard without a hydration mismatch', async ({ app, openUser }) => {
    const { page } = await openUser('Alice');
    const mismatches = watchHydration(page);

    await load(page, '/');
    await expect(page.locator('[data-testid=chat][data-mode=public]')).toBeVisible();
    await load(page, app.chatPath);
    await expect(page.locator('[data-testid=chat][data-mode=full]')).toBeVisible();
    await expect(page.getByTestId('online-count')).toBeVisible();
    expect(mismatches).toEqual([]);
});
