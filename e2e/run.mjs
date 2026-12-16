#!/usr/bin/env node
// Runs the browser tests against an Ably sandbox app.
//
// For each app it creates one sandbox app, prepares a throwaway SQLite database, builds the
// assets against the sandbox, runs Playwright and deletes the sandbox app again. The sandbox
// key only ever lives in the environment of the processes started here; no file gets it.
//
// An app that renders on the server (`ssr: true` in its file in apps/) also gets its server bundle
// built and the Inertia renderer started for the run, with INERTIA_SSR_THROW_ON_ERROR=true so a
// page that fails to render on the server fails its test instead of falling back to the browser.
//
// Usage: node run.mjs [--apps blade,svelte] [--keep-build] [playwright arguments...]
import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { existsSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { appNames, dirFor, loadApp, php, ssrUrl, urlFor } from './support/apps.ts';
import { createSandboxApp, deleteSandboxApp } from './support/sandbox.ts';

const here = path.dirname(fileURLToPath(import.meta.url));
const sandboxEndpoint = 'nonprod:sandbox';

let aborting = false;
const children = new Set();
const apps = new Map();

function run(command, args, options) {
    return new Promise((resolve) => {
        const child = spawn(command, args, { stdio: 'inherit', ...options });
        children.add(child);
        child.on('error', (error) => {
            children.delete(child);
            console.error(`[e2e] could not start ${command}: ${error.message}`);
            resolve(1);
        });
        child.on('close', (code, signal) => {
            children.delete(child);
            resolve(code ?? (signal ? 1 : 0));
        });
    });
}

/** Starts a long-running process, such as the Inertia renderer, without waiting for it to end. */
function start(command, args, options) {
    const child = spawn(command, args, { stdio: 'inherit', ...options });
    children.add(child);
    child.exited = new Promise((resolve) => {
        child.on('error', (error) => {
            console.error(`[e2e] could not start ${command}: ${error.message}`);
            resolve();
        });
        child.on('close', () => resolve());
    });
    child.exited.then(() => children.delete(child));
    return child;
}

// The renderer's health check, as Inertia's own SSR check calls it: https://github.com/inertiajs/inertia-laravel/blob/v3.8.0/src/Ssr/HttpGateway.php#L190
// Any HTTP status counts as answering (something listens there, and start-ssr would stop it); only a 2xx counts as up.
async function rendererAnswers() {
    try {
        const response = await fetch(`${ssrUrl}/health`, { signal: AbortSignal.timeout(1_000) });
        return { answers: true, ok: response.ok };
    } catch {
        return { answers: false, ok: false };
    }
}

async function waitForRenderer(renderer, timeoutMs) {
    let exited = false;
    renderer.exited.then(() => (exited = true));
    const deadline = Date.now() + timeoutMs;
    while (!exited && !aborting && Date.now() < deadline) {
        if ((await rendererAnswers()).ok) return true;
        await new Promise((resolve) => setTimeout(resolve, 250));
    }
    return false;
}

for (const signal of ['SIGINT', 'SIGTERM']) {
    process.on(signal, () => {
        if (aborting) process.exit(130);
        aborting = true;
        console.log(`[e2e] ${signal} received: stopping and cleaning up`);
        // Playwright stops its web server on SIGINT but not on SIGTERM, so it always gets SIGINT.
        for (const child of children) child.kill('SIGINT');
    });
}

function parseArgs(argv) {
    const options = { apps: null, keepBuild: false, passthrough: [] };
    for (let i = 0; i < argv.length; i++) {
        if (argv[i] === '--apps') options.apps = (argv[++i] ?? '').split(',').filter(Boolean);
        else if (argv[i].startsWith('--apps=')) options.apps = argv[i].slice(7).split(',').filter(Boolean);
        else if (argv[i] === '--keep-build') options.keepBuild = true;
        else options.passthrough.push(argv[i]);
    }
    return options;
}

function preflight(app) {
    const name = app.name;
    const dir = dirFor(app);
    const problems = [];
    if (!existsSync(path.join(dir, 'vendor'))) problems.push(`apps/${name}/vendor is missing: run "composer install" in apps/${name}`);
    if (!existsSync(path.join(dir, 'node_modules'))) problems.push(`apps/${name}/node_modules is missing: run "npm ci" in apps/${name}`);
    if (existsSync(path.join(dir, 'public/hot'))) problems.push(`apps/${name}/public/hot exists: stop the Vite dev server first`);
    if (existsSync(path.join(dir, 'bootstrap/cache/config.php'))) {
        problems.push(`apps/${name}/bootstrap/cache/config.php exists: run "php artisan config:clear" in apps/${name}`);
    }
    return problems;
}

async function preflightSsr(selected) {
    if (!selected.some((app) => app.ssr)) return [];
    // inertia:start-ssr first stops whatever renderer answers on this port, which could be somebody's
    // development renderer, so the run refuses to start instead of reusing or stopping it.
    if ((await rendererAnswers()).answers) return [`${ssrUrl} already answers: stop the Inertia SSR server ("php artisan inertia:stop-ssr") first`];
    return [];
}

async function runApp(app, options) {
    const name = app.name;
    const dir = dirFor(app);
    const dbFile = path.join(dir, 'database', 'e2e.sqlite');

    const baseEnv = { ...process.env };
    delete baseEnv.VITE_ABLY_ENDPOINT;
    // The kits' build:ssr builds the browser assets and then the server bundle in bootstrap/ssr.
    const build = app.ssr ? 'build:ssr' : 'build';

    console.log(`[e2e] ${name}: creating a sandbox app`);
    const sandbox = await createSandboxApp();
    let built = false;
    let renderer = null;
    let code = 1;
    try {
        const keyStr = sandbox.keys[0].keyStr;
        console.log(`[e2e] ${name}: sandbox app ${sandbox.appId.slice(0, 10)}`);
        const env = {
            ...baseEnv,
            ABLY_KEY: keyStr,
            ABLY_ENDPOINT: sandboxEndpoint,
            BROADCAST_CONNECTION: 'ably',
            APP_KEY: 'base64:' + randomBytes(32).toString('base64'),
            APP_ENV: 'local',
            APP_DEBUG: 'true',
            APP_URL: urlFor(app),
            DB_CONNECTION: 'sqlite',
            DB_DATABASE: dbFile,
            SESSION_DRIVER: 'database',
            CACHE_STORE: 'database',
            QUEUE_CONNECTION: 'sync',
            BCRYPT_ROUNDS: '4',
            LOG_CHANNEL: 'single',
            E2E_KEY_NAME: keyStr.split(':')[0],
            E2E_RUN: Date.now().toString(36),
            E2E_APP: name,
            ...(app.ssr ? { INERTIA_SSR_THROW_ON_ERROR: 'true' } : {}),
        };

        if (!existsSync(dbFile)) writeFileSync(dbFile, '');
        if (aborting) return 130;
        // migrate:fresh wipes the database, so make sure it is the throwaway one the child will actually use.
        if (env.DB_DATABASE !== path.join(dir, 'database', 'e2e.sqlite')) throw new Error(`refusing to reset ${env.DB_DATABASE}: it is not apps/${name}/database/e2e.sqlite`);
        code = await run(php, ['artisan', 'migrate:fresh', '--force'], { cwd: dir, env });
        if (code !== 0 || aborting) return code || 130;

        built = true;
        code = await run('npm', ['run', build], { cwd: dir, env: { ...env, VITE_ABLY_ENDPOINT: sandboxEndpoint } });
        if (code !== 0 || aborting) return code || 130;

        if (app.ssr) {
            console.log(`[e2e] ${name}: starting the Inertia SSR server on ${ssrUrl}`);
            // Start the Inertia SSR server: https://inertiajs.com/docs/v3/advanced/server-side-rendering#running-the-ssr-server
            renderer = start(php, ['artisan', 'inertia:start-ssr'], { cwd: dir, env });
            if (!(await waitForRenderer(renderer, 30_000))) {
                if (aborting) return 130;
                console.error(`[e2e] ${name}: the Inertia SSR server did not answer on ${ssrUrl}/health`);
                return 1;
            }
            console.log(`[e2e] ${name}: the Inertia SSR server is up (server rendering errors fail the run)`);
        }

        code = await run(path.join(here, 'node_modules', '.bin', 'playwright'), ['test', `--project=${name}`, ...options.passthrough], { cwd: here, env });
    } finally {
        if (renderer) {
            // Stop the Inertia SSR server, then SIGINT in case it did not get the request: https://inertiajs.com/docs/v3/advanced/server-side-rendering#running-the-ssr-server
            // stop-ssr asks over HTTP; the SIGINT reaches the renderer's Node process only where PHP has pcntl (start-ssr forwards it then).
            const running = () => renderer.exitCode === null && renderer.signalCode === null;
            if (running()) await run(php, ['artisan', 'inertia:stop-ssr'], { cwd: dir, env: baseEnv });
            if (running()) renderer.kill('SIGINT');
            await renderer.exited;
            console.log(`[e2e] ${name}: the Inertia SSR server stopped`);
        }
        const label = sandbox.appId.slice(0, 10);
        try {
            console.log(`[e2e] sandbox app ${label} deleted (HTTP ${await deleteSandboxApp(sandbox)})`);
        } catch (error) {
            console.warn(`[e2e] warning: could not delete sandbox app ${label}: ${error.statusCode ?? error.name}`);
        }
        if (built && options.keepBuild) console.log(`[e2e] ${name}: keeping the sandbox build (--keep-build)`);
        if (built && !options.keepBuild) {
            console.log(`[e2e] ${name}: rebuilding the assets for production`);
            const rebuilt = await run('npm', ['run', build], { cwd: dir, env: baseEnv });
            if (rebuilt !== 0) console.warn(`[e2e] warning: the rebuild failed; run "npm run ${build}" in apps/${name}`);
        }
    }
    return aborting ? 130 : code;
}

async function main() {
    const available = appNames();
    for (const name of available) apps.set(name, await loadApp(name));
    const options = parseArgs(process.argv.slice(2));
    const present = available.filter((name) => existsSync(dirFor(apps.get(name))));
    const selected = options.apps ?? present;
    const unknown = selected.filter((name) => !present.includes(name));
    if (unknown.length > 0) {
        console.error(`[e2e] unknown or missing apps: ${unknown.join(', ')} (available: ${present.join(', ')})`);
        return 2;
    }
    if (selected.length === 0) {
        console.error('[e2e] no apps found');
        return 2;
    }
    const selectedApps = selected.map((name) => apps.get(name));
    const problems = [...selectedApps.flatMap(preflight), ...(await preflightSsr(selectedApps))];
    if (problems.length > 0) {
        for (const problem of problems) console.error(`[e2e] ${problem}`);
        return 2;
    }

    let exitCode = 0;
    for (const name of selected) {
        if (aborting) break;
        let code;
        try {
            code = await runApp(apps.get(name), options);
        } catch (error) {
            console.error(`[e2e] ${name}: ${error.message}`);
            code = 1;
        }
        if (code !== 0) exitCode = code;
    }
    return aborting ? 130 : exitCode;
}

process.exit(await main());
