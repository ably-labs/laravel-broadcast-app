// The apps the tests can run against: one file per app in ../apps, holding plain data. Adding an
// app means adding its file; nothing in the shared code lists the apps.
// run.mjs loads this file through Node's type stripping (Node 22.18 or later), so it only uses
// syntax that can be erased: type annotations, no enums or parameter properties.
import { readdirSync } from 'node:fs';
import path from 'node:path';

export interface AppDefinition {
    /** Each app has its own port, so apps can run side by side. */
    port: number;
    /** Where a signed-in user lands: the page with the full chat. */
    chatPath: string;
    /** A signed-in page that is not the chat page, when the app has one. */
    awayPath?: string;
    /** The pages a signed-in user can open, in the order they link to each other; the first is where a full page load starts. */
    signedInPaths: string[];
    login: { email: string; password: string; submit: string };
    /** Selectors to click, in order, to sign out. */
    logout: string[];
    /** The class of the muted gray text, such as the sender's own line in the chat. */
    mutedTextClass: string;
    /**
     * The app renders its pages on the server (Inertia server-side rendering): run.mjs builds the server bundle
     * and starts the renderer, and specs/ssr.spec.ts runs for it.
     */
    ssr?: boolean;
}

/** Where the Inertia renderer listens: the `ssr.url` in each starter-kit app's config/inertia.php. */
export const ssrUrl = 'http://127.0.0.1:13714';

/** The definition plus the app's name, which is its file name and its directory in the repository. */
export type App = AppDefinition & { name: string };

export const php = process.env.E2E_PHP ?? 'php';

const appsDir = path.join(import.meta.dirname, '..', 'apps');

export function appNames(): string[] {
    return readdirSync(appsDir)
        .filter((file) => file.endsWith('.ts'))
        .map((file) => file.slice(0, -3))
        .sort();
}

export async function loadApp(name: string): Promise<App> {
    return { name, ...(await import(`../apps/${name}.ts`)).default };
}

export const urlFor = (app: App): string => `http://127.0.0.1:${app.port}`;

export const dirFor = (app: App): string => path.resolve(import.meta.dirname, '..', '..', 'apps', app.name);
