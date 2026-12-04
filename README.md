# Chat apps using Ably Broadcaster + Echo

Demo web-chat apps that use [Ably](https://ably.com) for Laravel broadcasting, built on Laravel 13. The server side uses [ably/laravel-broadcaster](https://github.com/ably/laravel-broadcaster) and the browser uses Ably's [Laravel Echo](https://github.com/ably-forks/laravel-echo).

Each folder at the root is a separate Laravel app with the same chat features, so you can compare frontends:

| App | Stack | Echo package | URL | Status |
|---|---|---|---|---|
| [`blade/`](blade) | Laravel 13 skeleton, Blade views and plain JavaScript, Fortify for login | `@ably/laravel-echo` | http://127.0.0.1:8000 | Ready |
| `react/` | Laravel React starter kit (Inertia) | `@ably/laravel-echo-react` | http://127.0.0.1:8001 | Coming in a later pull request |
| `vue/` | Laravel Vue starter kit (Inertia) | `@ably/laravel-echo-vue` | http://127.0.0.1:8002 | Coming in a later pull request |
| [`svelte/`](svelte) | Laravel Svelte starter kit (Inertia), Fortify for login | `@ably/laravel-echo-svelte` | http://127.0.0.1:8003 | Ready |

The files directly at the root (`app/`, `config/`, `resources/`, `composer.json`, `package.json`, ...) are the previous Laravel 8 version of the demo. They are still here while the migration is in progress and will be removed; they are not needed to run the apps above.

## Features

- Public chat rooms, for guests and signed-in users. Messages are published through Laravel, which broadcasts them to Ably.
- Registration and login.
- Private chat rooms for signed-in users, with client-to-client messages, a typing indicator and presence (who is in the room).
- An "Online" count of the signed-in users on the page.
- Several rooms open at once, one tab each.
- The live connection status, and token renewal through `/broadcasting/auth`.

## Requirements

- PHP 8.3 or later (8.3, 8.4 and 8.5 are tested) with the `pdo_sqlite` extension, and Composer 2.
- Node.js 22 (22.18 or later) or 24 (24.11 or later). The starter-kit apps' build tool, Vite+, does not support Node 23 or 25.
- An [Ably API key](https://faqs.ably.com/setting-up-and-managing-api-keys). Use the same Ably app for all the apps if you want them to share public rooms.

## Running an app

Each app has its own dependencies, `.env` file and SQLite database. For example, for the Blade app:

```sh
cd blade
composer setup     # installs PHP and npm dependencies, creates .env from .env.example, migrates the database, builds the assets
```

Then, in that app's `.env`, set your Ably key and switch broadcasting to Ably (`.env.example` ships with `BROADCAST_CONNECTION=log`, because the Ably broadcaster can't start without a key):

```dotenv
BROADCAST_CONNECTION=ably
ABLY_KEY=ROOT_API_KEY_COPIED_FROM_ABLY_WEB_DASHBOARD
```

`.env.example` already sets the app's URL and port. Keep the key on the server: the browser only gets short-lived tokens from `/broadcasting/auth`. Check with `php artisan config:show broadcasting` that the default connection is `ably`. Then start the app:

```sh
composer dev       # the web server on the app's port, Vite, the queue worker and the log viewer
```

and open the app's URL from the table above. Every app has its own port, so several can run side by side; Vite picks the first free port from 5173.

Use one app per browser profile at a time: browsers don't separate cookies by port, so two apps open in the same profile can sign each other out. To try two users, or two apps, use two browsers or profiles.

**Tips for testing by hand**

- For a second user, register one, or create a verified one with `php artisan tinker --execute "App\Models\User::factory()->create(['name' => 'B', 'email' => 'b@example.com'])"` (the password is `password`).
- After editing `.env`, run `php artisan config:clear` if the configuration was ever cached (`php artisan config:cache` or `optimize`), otherwise the old values stay in use.
- If the Vite dev server was stopped abruptly, delete `public/hot`: while it exists, pages keep loading assets from the stopped dev server.
- To reset the database, run `php artisan migrate:fresh --seed`. The seeder creates `test@example.com` with the password `password`.

Optional broadcaster settings, such as a shorter token lifetime (`ABLY_TOKEN_EXPIRY`), are listed, commented out, in each app's `.env.example`.

Don't run `php artisan install:broadcasting --ably`: it sets up Laravel's Pusher-compatible Ably driver, which this Echo doesn't use. The apps wire the broadcaster by hand instead.

## Using the apps

**As a guest**, join public rooms by any name. Messages are sent to Laravel, which broadcasts them to everyone in the room.

In the starter-kit apps, guests chat on the home page (`/`) and signed-in users on the dashboard (`/dashboard`), which needs a verified email address. `php artisan db:seed` creates a verified user, `test@example.com` with the password `password`; a new registration's verification link is written to `storage/logs/laravel.log`.

**Signed in**, you can also join private rooms. Their names must look like `room-<id>` (for example `room-1`), as authorized in each app's `routes/channels.php`. In private rooms, messages go from browser to browser as client events, and you can see who is in the room and who is typing.

Two apps that use the same Ably key share public rooms: a message sent in one appears in the other. Private rooms and presence are per app, because each app has its own users.

## Browser tests

[`e2e/`](e2e) has Playwright tests that run the main chat journeys in a real browser, against a temporary Ably sandbox app. They need no Ably key. See [`e2e/README.md`](e2e/README.md) to run them.

## Pre-release packages

The apps use pre-release versions of the Ably packages, which are not published yet:

- **Echo 2.0.0** is installed from the tarballs in [`vendor-local/`](vendor-local), built from the latest branch of Ably's Laravel Echo 2.0 work. `vendor-local/SHA256SUMS` holds their checksums (`cd vendor-local && shasum -a 256 -c SHA256SUMS`).
- **ably/laravel-broadcaster 2.0** is installed from its GitHub branch through a Composer VCS repository in each app's `composer.json`.

To pick up newer builds: replace the tarballs and `SHA256SUMS`, then in each app run `npm install --save-dev --ignore-scripts '@ably/laravel-echo@file:../vendor-local/ably-laravel-echo-2.0.0.tgz'` (plus the app's Echo adapter, if it has one) so the lock file records the new tarballs; for the broadcaster, run `composer update ably/laravel-broadcaster` in each app, on PHP 8.3 so the lock file stays installable on every supported PHP version.

## Screenshots

These show the previous version of the demo; the new apps look different.

**Public room**

<img src="docs/images/public_room.png" alt="Public room example">

**Private room**

<img src="docs/images/private_room.png" alt="Private room example">

**User registration**

<img src="docs/images/registration.png" alt="User registration example">
