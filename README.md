# Chat apps using Ably Broadcaster + Echo

Demo web-chat apps that use [Ably](https://ably.com) for Laravel broadcasting, built on Laravel 13. The server side uses [ably/laravel-broadcaster](https://github.com/ably/laravel-broadcaster) and the browser uses Ably's [Laravel Echo](https://github.com/ably-forks/laravel-echo).

## Features

- Public chat rooms, for guests and signed-in users. Messages are published through Laravel, which broadcasts them to Ably.
- Registration and login.
- Private chat rooms for signed-in users, with client-to-client messages, a typing indicator (you never see your own) and presence (who is in the room).
- In private rooms, an optional "Send via server (to others)" setting sends a message through Laravel instead of as a client event.
- An "Online" count of the signed-in users on the page, and an Online list. In a private room, you can invite someone from the list: they get a toast with Join on any page, and Do not disturb drops invites.
- Several rooms open at once, one tab each.
- The live connection status, and token renewal through `/broadcasting/auth`.

## The apps

Each app folder (`apps/blade/`, `apps/react/`, `apps/vue/`, `apps/svelte/`) is a separate Laravel app with the same chat features, so you can compare frontends. Open an app's README for its requirements, setup and usage.

| App                 | Stack                                                                    | Port | Guide                           |
| ------------------- | ------------------------------------------------------------------------ | ---- | ------------------------------- |
| [`apps/blade/`](apps/blade)   | Laravel 13 skeleton, Blade views and plain JavaScript, Fortify for login | 8000 | [`apps/blade/README.md`](apps/blade/README.md) |
| [`apps/react/`](apps/react)   | Laravel React starter kit (Inertia), Fortify for login                   | 8001 | [`apps/react/README.md`](apps/react/README.md) |
| [`apps/vue/`](apps/vue)       | Laravel Vue starter kit (Inertia), Fortify for login                     | 8002 | [`apps/vue/README.md`](apps/vue/README.md) |
| [`apps/svelte/`](apps/svelte) | Laravel Svelte starter kit (Inertia), Fortify for login                  | 8003 | [`apps/svelte/README.md`](apps/svelte/README.md) |

Each app uses its own Echo package: `@ably/laravel-echo` for Blade, and the adapter `@ably/laravel-echo-react`, `@ably/laravel-echo-vue` or `@ably/laravel-echo-svelte` for the starter kits.

## Repo layout

- `apps/`: the four apps, one folder each (`apps/blade/`, `apps/react/`, `apps/vue/`, `apps/svelte/`), as in the table above. Each one is self-contained, with its own `package.json`, `composer.json` and lock files.
- [`e2e/`](e2e): Playwright browser tests that run against all the apps.
- [`vendor-local/`](vendor-local): the pre-release Echo packages the apps install (see [Pre-release packages](#pre-release-packages)).
- `docs/`: the screenshots below.
- `.github/`: the CI workflows.

## Your Ably account and key

Every app needs an [Ably API key](https://faqs.ably.com/setting-up-and-managing-api-keys). You can use the same Ably app (and key) for all the apps: they then share public rooms, so a message sent in one app appears in the others. Each app has its own `.env` file, database and users. Keep the key on the server, in the app's `.env`: the browser only gets short-lived tokens from `/broadcasting/auth`.

## Running an app

1. Open the app's README from the table above and follow its steps.
2. In short, for any app:

   ```sh
   cd apps/blade      # or the folder of another app
   composer setup     # installs the dependencies, creates .env, migrates the database, builds the assets
   # in .env: set BROADCAST_CONNECTION=ably and ABLY_KEY=...
   composer dev       # starts the app on its port
   ```

   Each app's README also has the manual steps, and each app has a `.nvmrc` (Node 24).

   If you ran `npm install` in an app folder before, restore its `package-lock.json` first (`git checkout HEAD -- package-lock.json`); see the app's README.

Use one app per browser profile at a time: browsers don't separate cookies by port, so two apps open in the same profile share cookies such as `XSRF-TOKEN`, and a request in one can fail with 419 Page Expired after you use the other. To try two users, or two apps, use two browsers or profiles.

## Using the apps

**As a guest**, join public rooms by any name. Messages are sent to Laravel, which broadcasts them to everyone in the room.

**Signed in**, you can also join private rooms. Their names must look like `room-<id>` (for example `room-1`). In private rooms, messages go from browser to browser as client events, and you can see who is in the room and who else is typing.

**Inviting someone:** with a private room open, the Online list shows an Invite button next to everyone who is not in that room. After you click it the button says Invited, and the other person sees a toast, "<you> invited you to <room>", with Join and Dismiss, wherever they are in the app. The toast closes by itself after 30 seconds. Do not disturb, next to the connection status, drops invites while it is on.

Two apps that use the same Ably key share public rooms. Private rooms and presence are per app, because each app has its own users. Each app's README has the details, including how to sign in.

## Browser tests

[`e2e/`](e2e) has Playwright tests that run the main chat journeys in a real browser, against a temporary Ably sandbox app. They need no Ably key. To run them for one app, for example Blade:

```sh
cd e2e
node run.mjs --apps blade
```

See [`e2e/README.md`](e2e/README.md) for the one-time setup and all the options. Add `--ui` to run the tests from the Playwright UI (see [Run the tests from the Playwright UI](e2e/README.md#run-the-tests-from-the-playwright-ui)).

## Pre-release packages

The apps use pre-release versions of the Ably packages, which are not published yet:

- **Echo 2.0.0** is installed from the tarballs in [`vendor-local/`](vendor-local), built from the latest branch of Ably's Laravel Echo 2.0 work. They replace an earlier build with the same version number: in this one the Echo adapters behave like upstream Laravel Echo during server-side rendering (they run only in the browser), and the starter-kit apps are set up for that (see Server-side rendering in the [React](apps/react/README.md#server-side-rendering), [Vue](apps/vue/README.md#server-side-rendering) and [Svelte](apps/svelte/README.md#server-side-rendering) READMEs). `vendor-local/SHA256SUMS` holds their checksums (`cd vendor-local && shasum -a 256 -c SHA256SUMS`).
- **ably/laravel-broadcaster 2.0** is installed from its GitHub branch through a Composer VCS repository in each app's `composer.json`.

The `vendor-local/` tarballs are temporary until the Echo 2.0 and laravel-broadcaster 2.0 release; then the apps install the published packages.

To pick up newer builds: replace the tarballs and `SHA256SUMS`, then in each app run `npm install --save-dev --ignore-scripts '@ably/laravel-echo@file:../../vendor-local/ably-laravel-echo-2.0.0.tgz'` (plus the app's Echo adapter, if it has one) so the lock file records the new tarballs; for the broadcaster, run `composer update ably/laravel-broadcaster` in each app, on PHP 8.3 so the lock file stays installable on every supported PHP version.

## Screenshots

These show the previous version of the demo; the new apps look different.

**Public room**

<img src="docs/images/public_room.png" alt="Public room example">

**Private room**

<img src="docs/images/private_room.png" alt="Private room example">

**User registration**

<img src="docs/images/registration.png" alt="User registration example">
