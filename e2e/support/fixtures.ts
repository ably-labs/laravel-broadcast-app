import { test as base, expect, type BrowserContext, type Page } from '@playwright/test';
import { spawnSync } from 'node:child_process';
import { dirFor, php, type App } from './apps.ts';

export interface TestUser {
    name: string;
    email: string;
    password: string;
}

export interface Session {
    context: BrowserContext;
    page: Page;
    user?: TestUser;
}

export interface TestOptions {
    /** The app under test; set per project in playwright.config.ts. */
    app: App;
}

interface Fixtures {
    createUser: (name: string) => TestUser;
    login: (page: Page, user: TestUser) => Promise<void>;
    logout: (page: Page) => Promise<void>;
    openGuest: (label?: string) => Promise<Session>;
    openUser: (name?: string) => Promise<Session>;
}

const runId = process.env.E2E_RUN ?? 'local';
let counter = 0;

/** A name that is unique across the whole run, for users and rooms. */
export const uniqueRoom = (prefix: string): string => `${prefix}-${runId}-${++counter}`;

function jwtKid(body: string): string | undefined {
    const jwt = body.match(/[\w-]+\.[\w-]+\.[\w-]+/)?.[0];
    if (!jwt) return undefined;
    try {
        return JSON.parse(Buffer.from(jwt.split('.')[0], 'base64url').toString()).kid;
    } catch {
        return undefined;
    }
}

// Rooms and messages. The inactive panes stay in the DOM, hidden, so everything is scoped to the visible one.

export const activePane = (page: Page) => page.getByTestId('pane').filter({ visible: true });

export const tab = (page: Page, room: string, type?: 'public' | 'private') =>
    page.locator(`[data-testid=tab][data-room="${room}"]${type ? `[data-type=${type}]` : ''}`);

export const messages = (page: Page, kind: 'status' | 'user' | 'broadcast', text: string) =>
    activePane(page).locator(`[data-testid=message][data-kind=${kind}]`, { hasText: text });

/** Open the join dialog and submit a room name, without waiting for the result. */
export async function submitRoom(page: Page, kind: 'public' | 'private', room: string) {
    await page.getByTestId(`join-${kind}`).click();
    await page.getByTestId('dialog-input').fill(room);
    await page.getByTestId('dialog-confirm').click();
}

async function joinRoom(page: Page, kind: 'public' | 'private', room: string) {
    await submitRoom(page, kind, room);
    await expect(messages(page, 'status', `Subscribed to ${kind} room ${room}`)).toHaveCount(1);
}

export const joinPublic = (page: Page, room: string) => joinRoom(page, 'public', room);
export const joinPrivate = (page: Page, room: string) => joinRoom(page, 'private', room);

/** The member count shows a placeholder until the room's presence has synced; a second member should join after that. */
export const waitForPresence = (page: Page) => expect(activePane(page).getByTestId('member-count')).not.toHaveText('–');

export async function send(page: Page, text: string) {
    await activePane(page).getByTestId('message-input').fill(text);
    await activePane(page).getByTestId('send').click();
}

export const leave = (page: Page) => activePane(page).getByTestId('leave').click();

/**
 * Every page shows each text exactly once. The texts are in the order they were sent: the last one is
 * checked first, because messages arrive in order, so a duplicate of an earlier one would be there by then.
 */
export async function expectSeenOnce(pages: Page[], kind: 'status' | 'user' | 'broadcast', ...texts: string[]) {
    for (const page of pages) {
        for (const text of [...texts].reverse()) {
            await expect(messages(page, kind, text)).toHaveCount(1);
        }
    }
}

export const test = base.extend<Fixtures & TestOptions>({
    // Replaced by the project's value in playwright.config.ts.
    app: [undefined as unknown as App, { option: true }],

    createUser: async ({ app }, use) => {
        await use((name) => {
            if (!/^[A-Za-z0-9-]+$/.test(name)) throw new Error(`unsafe user name: ${name}`);
            const email = `${name}-${runId}-${++counter}@example.com`.toLowerCase();
            const code = `App\\Models\\User::factory()->create(['name' => '${name}', 'email' => '${email}']);`;
            const result = spawnSync(php, ['artisan', 'tinker', '--execute', code], { cwd: dirFor(app), env: process.env, encoding: 'utf8' });
            if (result.status !== 0) throw new Error(`could not create user ${name}: ${(result.stderr || result.stdout).slice(0, 300)}`);
            return { name, email, password: 'password' };
        });
    },

    login: async ({ app }, use) => {
        await use(async (page, user) => {
            await page.goto('/login');
            await page.locator(app.login.email).fill(user.email);
            await page.locator(app.login.password).fill(user.password);
            await page.locator(app.login.submit).click();
            await page.waitForURL((url) => url.pathname === app.chatPath);
        });
    },

    logout: async ({ app }, use) => {
        await use(async (page) => {
            for (const selector of app.logout) await page.locator(selector).click();
        });
    },

    // Every context fails the test unless its token requests used the sandbox key (a guard against
    // a config cache or an .env override pointing the app at another Ably app) and it had no
    // uncaught page error.
    openGuest: async ({ browser }, use, testInfo) => {
        const tracked: { context: BrowserContext; label: string; kids: string[]; pageErrors: string[]; consoleErrors: string[]; pending: Promise<void>[] }[] = [];

        await use(async (label = `guest ${tracked.length + 1}`) => {
            const context = await browser.newContext();
            const page = await context.newPage();
            const entry = { context, label, kids: [] as string[], pageErrors: [] as string[], consoleErrors: [] as string[], pending: [] as Promise<void>[] };
            tracked.push(entry);
            page.on('pageerror', (error) => entry.pageErrors.push(error.message));
            page.on('console', (message) => {
                if (message.type() !== 'error') return;
                const { url, lineNumber } = message.location();
                // Logged errors arrive as objects (the text alone is just a minified name), so read them in the page.
                const describe = (value: any) =>
                    value && typeof value === 'object' && 'message' in value
                        ? `${value.name ?? 'Error'}: ${value.message}${value.code ? ` (code ${value.code})` : ''}`
                        : typeof value === 'object' ? JSON.stringify(value) : String(value);
                entry.pending.push(
                    Promise.all(message.args().map((arg) => arg.evaluate(describe).catch(() => null)))
                        .then((parts) => {
                            const text = parts.every((part) => part !== null) && parts.length > 0 ? parts.join(' ') : message.text();
                            entry.consoleErrors.push(`${text}${url ? ` (${url}:${lineNumber})` : ''}`);
                        })
                        .catch(() => undefined),
                );
            });
            page.on('response', (response) => {
                if (new URL(response.url()).pathname !== '/broadcasting/auth' || response.request().method() !== 'POST') return;
                entry.pending.push(
                    response
                        .text()
                        .then((body) => {
                            const kid = jwtKid(body);
                            if (kid) entry.kids.push(kid);
                        })
                        .catch(() => undefined),
                );
            });
            await page.goto('/');
            await expect(page.getByTestId('connection-status')).toHaveText('connected');
            return { context, page };
        });

        const failures: string[] = [];
        for (const entry of tracked) {
            await Promise.all(entry.pending);
            // Leave the rooms at once instead of waiting for the connection to time out.
            await entry.context.pages()[0]?.goto('about:blank').catch(() => undefined);
            await entry.context.close();
            // Attach only: Ably and Echo log some errors legitimately, so these never fail a test.
            if (entry.consoleErrors.length > 0) {
                await testInfo.attach(`console errors (${entry.label})`, { body: entry.consoleErrors.join('\n'), contentType: 'text/plain' });
            }
            if (entry.pageErrors.length > 0) failures.push(`uncaught page errors: ${entry.pageErrors.join(' | ')}`);
            const wrong = entry.kids.filter((kid) => kid !== process.env.E2E_KEY_NAME);
            if (entry.kids.length === 0 || wrong.length > 0) {
                const seen = entry.kids.length === 0 ? 'no token request was seen' : `unexpected key name ${wrong[0].slice(0, 6)}`;
                failures.push(`the app is not using the sandbox key (${seen}): check for a config cache or an .env override`);
            }
        }
        if (failures.length > 0) throw new Error(failures.join('\n'));
    },

    openUser: async ({ openGuest, createUser, login }, use) => {
        await use(async (name = 'User') => {
            const user = createUser(name);
            const session = await openGuest(name);
            await login(session.page, user);
            await expect(session.page.getByTestId('connection-status')).toHaveText('connected');
            return { ...session, user };
        });
    },
});

export { expect };
