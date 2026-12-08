#!/usr/bin/env node
// Runs the browser tests against an Ably sandbox app.
//
// For each app it creates one sandbox app, prepares a throwaway SQLite database, builds the
// assets against the sandbox, runs Playwright and deletes the sandbox app again. The sandbox
// key only ever lives in the environment of the processes started here; no file gets it.
//
// Usage: node run.mjs [--apps blade,svelte] [--keep-build] [playwright arguments...]
import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { existsSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { appNames, dirFor, loadApp, php, urlFor } from './support/apps.ts';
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

async function runApp(app, options) {
    const name = app.name;
    const dir = dirFor(app);
    const dbFile = path.join(dir, 'database', 'e2e.sqlite');

    const baseEnv = { ...process.env };
    delete baseEnv.VITE_ABLY_ENDPOINT;

    console.log(`[e2e] ${name}: creating a sandbox app`);
    const sandbox = await createSandboxApp();
    let built = false;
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
        };

        if (!existsSync(dbFile)) writeFileSync(dbFile, '');
        if (aborting) return 130;
        // migrate:fresh wipes the database, so make sure it is the throwaway one the child will actually use.
        if (env.DB_DATABASE !== path.join(dir, 'database', 'e2e.sqlite')) throw new Error(`refusing to reset ${env.DB_DATABASE}: it is not apps/${name}/database/e2e.sqlite`);
        code = await run(php, ['artisan', 'migrate:fresh', '--force'], { cwd: dir, env });
        if (code !== 0 || aborting) return code || 130;

        built = true;
        code = await run('npm', ['run', 'build'], { cwd: dir, env: { ...env, VITE_ABLY_ENDPOINT: sandboxEndpoint } });
        if (code !== 0 || aborting) return code || 130;

        code = await run(path.join(here, 'node_modules', '.bin', 'playwright'), ['test', `--project=${name}`, ...options.passthrough], { cwd: here, env });
    } finally {
        const label = sandbox.appId.slice(0, 10);
        try {
            console.log(`[e2e] sandbox app ${label} deleted (HTTP ${await deleteSandboxApp(sandbox)})`);
        } catch (error) {
            console.warn(`[e2e] warning: could not delete sandbox app ${label}: ${error.statusCode ?? error.name}`);
        }
        if (built && options.keepBuild) console.log(`[e2e] ${name}: keeping the sandbox build (--keep-build)`);
        if (built && !options.keepBuild) {
            console.log(`[e2e] ${name}: rebuilding the assets for production`);
            const rebuilt = await run('npm', ['run', 'build'], { cwd: dir, env: baseEnv });
            if (rebuilt !== 0) console.warn(`[e2e] warning: the rebuild failed; run "npm run build" in apps/${name}`);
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
    const problems = selected.map((name) => apps.get(name)).flatMap(preflight);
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
