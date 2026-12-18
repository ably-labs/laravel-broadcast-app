import { test as base, expect, type BrowserContext, type Page } from '@playwright/test';
import { spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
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
    /** Another tab in the same context, so with the same session cookies. Meant for a signed-in session. */
    openTab: (path?: string) => Promise<Page>;
    /** The channel names this context asked to authorize, in order (the `channel_name` of each POST to /broadcasting/auth). */
    authChannels: string[];
}

export interface TestOptions {
    /** The app under test; set per project in playwright.config.ts. */
    app: App;
}

interface Fixtures {
    createUser: (name: string) => TestUser;
    login: (page: Page, user: TestUser) => Promise<void>;
    logout: (page: Page) => Promise<void>;
    /** Console errors a test expects (matched against the logged text); any other console error fails the test. */
    allowConsoleErrors: (...patterns: RegExp[]) => void;
    allowedConsoleErrors: RegExp[];
    openGuest: (label?: string) => Promise<Session>;
    openUser: (name?: string) => Promise<Session>;
}

// Playwright starts a new worker after a failure, and the counter starts again at 0 while the run id
// stays. The random tag, drawn once per worker, keeps names (and the unique emails) apart.
const unique = `${process.env.E2E_RUN ?? 'local'}-${randomBytes(3).toString('hex')}`;
let counter = 0;

/** A name that is unique across the whole run and across workers, for users and rooms. */
export const uniqueRoom = (prefix: string): string => `${prefix}-${unique}-${++counter}`;

/** A user name no other test uses, so a row or a toast can be found by name; it only has letters, digits and dashes. */
export const uniqueUser = uniqueRoom;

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

export type MessageKind = 'status' | 'user' | 'broadcast' | 'sent';

export const messages = (page: Page, kind: MessageKind, text: string) =>
    activePane(page).locator(`[data-testid=message][data-kind=${kind}]`, { hasText: text });

/** Open the join dialog and submit a room name, without waiting for the result. */
export async function submitRoom(page: Page, kind: 'public' | 'private', room: string) {
    await page.getByTestId(`join-${kind}`).click();
    await page.getByTestId('dialog-input').fill(room);
    await page.getByTestId('dialog-confirm').click();
}

async function joinRoom(page: Page, kind: 'public' | 'private', room: string) {
    await submitRoom(page, kind, room);
    await expect(messages(page, 'status', `Subscribed to ${kind} room ${room}`)).toHaveCount(1, { timeout: 10_000 });
}

export const joinPublic = (page: Page, room: string) => joinRoom(page, 'public', room);
export const joinPrivate = (page: Page, room: string) => joinRoom(page, 'private', room);

/** How long a count may take to show after a fresh join: the first presence sync after a cold attach is the slowest step. */
export const PRESENCE_SYNC = 10_000;

/** The member count shows a placeholder until the room's presence has synced; a second member should join after that. */
export const waitForPresence = (page: Page, expected: number) =>
    expect(activePane(page).getByTestId('member-count')).toHaveText(String(expected), { timeout: PRESENCE_SYNC });

// Invitations: the Online list, invite toasts and the state of the invite listener.

export const toasts = (page: Page, text?: string) => page.getByTestId('invite-toast').filter(text ? { hasText: text } : {});

export const inviteState = (page: Page) => page.getByTestId('invite-state');

/** The listener is ready once its channel is attached; an invite sent before that would be lost. */
export const waitForInviteChannel = (page: Page) => expect(inviteState(page)).toHaveAttribute('data-state', 'listening', { timeout: 10_000 });

/** A row of the Online list; there is one per person, however many tabs the person has open. */
export const onlineRow = (page: Page, name: string) => page.getByTestId('online-user').filter({ hasText: name });

export const inviteButton = (page: Page, name: string) => onlineRow(page, name).getByTestId('invite');

export async function send(page: Page, text: string) {
    await activePane(page).getByTestId('message-input').fill(text);
    await activePane(page).getByTestId('send').click();
}

export const leave = (page: Page) => activePane(page).getByTestId('leave').click();

let sentinels = 0;

/**
 * Every page shows each text exactly once. The sender then sends one more message and waits until every page
 * shows it. Messages arrive in order, so a duplicate of an earlier one would be there by then.
 *
 * When the sender's own line has another kind than the others' lines (a message sent through the server shows
 * as `sent` for the sender and as `broadcast` for everyone else), pass the sender's kind first; the sender
 * must then show no line of the others' kind for these texts.
 */
export async function expectSeenOnceAs(sender: Page, others: Page[], senderKind: MessageKind, othersKind: MessageKind, ...texts: string[]) {
    const checked: [Page, MessageKind][] = [[sender, senderKind], ...others.map((page): [Page, MessageKind] => [page, othersKind])];
    await expectSeenOnceOn(sender, checked, ...texts);
    if (senderKind !== othersKind) {
        for (const text of texts) await expect(messages(sender, othersKind, text)).toHaveCount(0);
    }
}

/** Only the pages passed in are checked; the sender is checked only when it is one of them. */
export const expectSeenOnce = (sender: Page, pages: Page[], kind: MessageKind, ...texts: string[]) =>
    expectSeenOnceOn(sender, pages.map((page): [Page, MessageKind] => [page, kind]), ...texts);

async function expectSeenOnceOn(sender: Page, checked: [Page, MessageKind][], ...texts: string[]) {
    const sentinel = `end-of-messages-${++sentinels}`;
    await send(sender, sentinel);
    for (const [page, kind] of checked) await expect(messages(page, kind, sentinel)).toHaveCount(1);
    for (const [page, kind] of checked) {
        for (const text of [...texts, sentinel]) await expect(messages(page, kind, text)).toHaveCount(1);
    }
}

export const test = base.extend<Fixtures & TestOptions>({
    // Replaced by the project's value in playwright.config.ts.
    app: [undefined as unknown as App, { option: true }],

    allowedConsoleErrors: async ({}, use) => use([]),
    allowConsoleErrors: async ({ allowedConsoleErrors }, use) => use((...patterns) => void allowedConsoleErrors.push(...patterns)),

    createUser: async ({ app }, use) => {
        await use((name) => {
            if (!/^[A-Za-z0-9-]+$/.test(name)) throw new Error(`unsafe user name: ${name}`);
            const email = `${name}-${unique}-${++counter}@example.com`.toLowerCase();
            const code = `App\\Models\\User::factory()->create(['name' => '${name}', 'email' => '${email}']);`;
            const result = spawnSync(php, ['artisan', 'tinker', '--execute', code], { cwd: dirFor(app), env: process.env, encoding: 'utf8' });
            if (result.status !== 0) throw new Error(`could not create user ${name}: ${(result.stderr || result.stdout).slice(0, 300)}`);
            return { name, email, password: 'password' };
        });
    },

    login: async ({ app }, use) => {
        await use(async (page, user) => {
            if (app.ssr) {
                // A submit before hydration is a plain form post, so retry the whole sign-in: https://playwright.dev/docs/test-assertions#expecttopass
                await expect(async () => {
                    await page.goto('/login');
                    await page.locator(app.login.email).fill(user.email);
                    await page.locator(app.login.password).fill(user.password);
                    await page.locator(app.login.submit).click();
                    await expect(page).toHaveURL((url) => url.pathname === app.chatPath, { timeout: 5_000 });
                }).toPass({ timeout: 30_000 });
                return;
            }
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
    // uncaught page error or console error that the test did not allow.
    openGuest: async ({ browser, app, allowedConsoleErrors }, use, testInfo) => {
        const tracked: { context: BrowserContext; label: string; kids: string[]; authChannels: string[]; pageErrors: string[]; consoleErrors: string[]; pending: Promise<void>[] }[] = [];

        await use(async (label = `guest ${tracked.length + 1}`) => {
            const context = await browser.newContext();
            const entry = { context, label, kids: [] as string[], authChannels: [] as string[], pageErrors: [] as string[], consoleErrors: [] as string[], pending: [] as Promise<void>[] };
            tracked.push(entry);
            const watch = (page: Page) => {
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
                page.on('request', (request) => {
                    if (new URL(request.url()).pathname !== '/broadcasting/auth' || request.method() !== 'POST') return;
                    try {
                        entry.authChannels.push(JSON.parse(request.postData() ?? '{}').channel_name);
                    } catch {
                        // A body that is not JSON names no channel.
                    }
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
            };
            const page = await context.newPage();
            watch(page);
            await page.goto('/');
            await expect(page.getByTestId('connection-status')).toHaveText('connected', { timeout: 10_000 });
            const openTab = async (path = app.chatPath) => {
                const tab = await context.newPage();
                watch(tab);
                await tab.goto(path);
                await expect(tab.getByTestId('connection-status')).toHaveText('connected', { timeout: 10_000 });
                return tab;
            };
            return { context, page, openTab, authChannels: entry.authChannels };
        });

        const failures: string[] = [];
        for (const entry of tracked) {
            await Promise.all(entry.pending);
            // Leave the rooms at once instead of waiting for the connection to time out.
            await Promise.all(entry.context.pages().map((page) => page.goto('about:blank').catch(() => undefined)));
            await entry.context.close();
            if (entry.consoleErrors.length > 0) {
                await testInfo.attach(`console errors (${entry.label})`, { body: entry.consoleErrors.join('\n'), contentType: 'text/plain' });
            }
            const unexpected = entry.consoleErrors.filter((text) => !allowedConsoleErrors.some((pattern) => pattern.test(text)));
            if (unexpected.length > 0) failures.push(`unexpected console errors (${entry.label}): ${unexpected.join(' | ')}`);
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
            await expect(session.page.getByTestId('connection-status')).toHaveText('connected', { timeout: 10_000 });
            return { ...session, user };
        });
    },
});

export { expect };
