# Chat app: Blade

The Laravel 13 Blade app of this demo: the Laravel skeleton with Blade views and plain JavaScript, Fortify for sign-in, and Ably's Laravel Echo (`@ably/laravel-echo`) in the browser. It runs at http://127.0.0.1:8000. For the other apps and the repository layout, see the [root README](../../README.md).

## 1. Requirements

- PHP 8.3 or later with the `pdo_sqlite` extension, and Composer 2. The app requires `^8.3` (`composer.json`); 8.3, 8.4 and 8.5 are tested.
- Laravel 13 (`laravel/framework` `^13.17`). Composer installs it.
- Node.js 24 (the version in `.nvmrc`; with nvm, run `nvm install` once in this folder (it installs and switches to the latest Node 24), then `nvm use` in each new terminal) or another supported version (22.13 or later), with npm. This app uses plain Vite, not Vite+, so there is no upper limit; the lower limit (22.13) comes from `@laravel/multiplex`, which `composer dev` uses to run its processes; the Echo packages need Node 22 or later.
- An [Ably API key](https://faqs.ably.com/setting-up-and-managing-api-keys).

## 2. Set up

Quick start: `composer setup`, then configure Ably (step 3), then `composer dev` (step 4).

From the repository root:

```sh
cd apps/blade
composer setup
```

If you ran `npm install` (or an older `composer setup`) in this folder before, check that `package-lock.json` is unchanged first: `git status --short package-lock.json` should print nothing. If it is listed as modified, restore it with `git checkout HEAD -- package-lock.json` before running `composer setup`.

`composer setup` runs, in order: `composer install`; copy `.env.example` to `.env` if there is no `.env`; `php artisan key:generate`; `php artisan migrate --force --seed` (this also creates the SQLite database file and the demo users); `npm ci --ignore-scripts`; and `npm run build`.

`composer setup` installs the JavaScript packages with `npm ci`, which installs exactly what `package-lock.json` lists and never changes it. To add packages later, use npm 10, or npm 11.6.3 or later: npm 11.6.2 rewrites `package-lock.json` (see [Troubleshooting](#11-troubleshooting)).

### Manual setup

To run the steps yourself, in this folder:

```sh
composer install
cp .env.example .env   # skip if you already have a .env
php artisan key:generate
php artisan migrate --seed
npm ci --ignore-scripts
npm run build
```

The first `php artisan migrate` asks whether to create `database/database.sqlite`, because it does not exist yet: answer yes. (`composer setup` creates it without asking, because it runs `migrate --force --seed`.)

Then configure Ably (step 3) and run the app in two terminals: `php artisan serve` and `npm run dev`. No queue worker is needed for the chat (see [Run in production](#5-run-in-production)).

## 3. Configure Ably

In `.env`, set your key and switch broadcasting to Ably. `.env.example` ships with `BROADCAST_CONNECTION=log`, because the Ably broadcaster can't start without a key:

```dotenv
BROADCAST_CONNECTION=ably
ABLY_KEY=ROOT_API_KEY_COPIED_FROM_ABLY_WEB_DASHBOARD
```

Then check that the default connection is `ably`:

```sh
php artisan config:show broadcasting
```

`.env.example` already sets the app's URL and port (`APP_URL`, `SERVER_PORT=8000`). Keep the key on the server: the browser only gets short-lived tokens from `/broadcasting/auth`.

Optional broadcaster settings are in `.env.example`, commented out, with their defaults: `ABLY_TOKEN_EXPIRY`, `ABLY_DISABLE_PUBLIC_CHANNELS`, `ABLY_SYNC_SERVER_TIME` and `ABLY_GUEST_ID_PREFIX`. `ABLY_ENDPOINT` and `VITE_ABLY_ENDPOINT` are optional. Leave them unset to use Ably's default production endpoint, or set both to the same value to use a custom endpoint, such as a dedicated cluster or your own domain ([Ably docs](https://ably.com/docs/platform/account/enterprise-customization)). `VITE_ABLY_ENDPOINT` is compiled into the JavaScript, so rebuild (`npm run build`) after changing it. Ably's SDKs have no default fallback hosts for a custom domain, and this demo does not configure any (see [ably/laravel-broadcaster#89](https://github.com/ably/laravel-broadcaster/issues/89)). The [browser tests](#10-browser-tests-for-this-app) set both to the Ably sandbox themselves.

Don't run `php artisan install:broadcasting --ably`: it sets up Laravel's Pusher-compatible Ably driver, which this Echo doesn't use, and it edits `.env`. The app wires the broadcaster by hand instead.

## 4. Run in development

```sh
composer dev
```

This runs `php artisan dev`, which starts the web server (`php artisan serve`, on `SERVER_PORT`), the queue worker (`queue:listen`), Pail (the log viewer, only where PHP has the `pcntl` extension) and `npm run dev` (the Vite dev server). Open http://127.0.0.1:8000.

Alternatively, run `php artisan serve` and `npm run dev` in two terminals.

## 5. Run in production

This app has no server-side rendering, so there is no SSR process to run.

1. Stop `composer dev` and delete `public/hot` if it is still there: while it exists, Laravel loads assets from the stopped Vite server.
2. In `.env`, set `APP_ENV=production` and `APP_DEBUG=false`.
3. Build the assets with `npm run build`.
4. Serve the app with a web server, or with `php artisan serve`.

To go back to development, set `APP_ENV=local` and `APP_DEBUG=true` again.

A queue worker is not needed for the chat: the message events are `ShouldBroadcastNow`, so they are sent at once (`app/Events`).

## 6. Users and sign-in

- Guests and signed-in users all use the same page, `/`. Guests get public rooms; signed-in users also get private rooms, presence and the Online count.
- Run `php artisan db:seed` to create verified users, but only with `APP_ENV=local` (in other environments it creates none): `test@example.com` with the password `password`, and `alice@test.com` and `bob@test.com` with the password `1234`. `composer setup` runs the seeder for you. Existing users are left alone, so it is safe to run again.
- To create a second user, register one on `/register`, or run:

  ```sh
  php artisan tinker --execute "App\Models\User::factory()->create(['name' => 'B', 'email' => 'b@example.com'])"
  ```

  The password is `password`.

- There is no email verification in this app: registering signs you in at once. Signing in, registering and signing out are full page loads.

## 7. Stop and reset

- Press Ctrl+C in the terminal that runs `composer dev`.
- In production, press Ctrl+C in the terminal running `php artisan serve`, or stop your web server.
- To reset the database, run `php artisan migrate:fresh --seed` (in production it asks you to confirm).
- If the configuration was ever cached (`php artisan config:cache` or `optimize`), run `php artisan config:clear` after editing `.env`, otherwise the old values stay in use.
- If the Vite dev server was stopped abruptly, delete `public/hot`: while it exists, pages keep loading assets from the stopped dev server.

## 8. Tips for testing by hand

- Use two browser profiles (or two browsers) for two users: a profile has one session per site, and browsers don't separate cookies by port.
- Create a second user as described in [Users and sign-in](#6-users-and-sign-in).
- To see the token renewed, set `ABLY_TOKEN_EXPIRY=60` in `.env` and run `php artisan config:clear`, then reload the page and watch the Network tab in DevTools: a new `/broadcasting/auth` request is made about every minute while the status stays connected.
- To see the reconnection, set the network to offline in the browser's DevTools: the status goes to reconnecting, and back to connected when you go online.
- To try an invite, sign in as two users in two browser profiles, open a private room as the first and click Invite next to the second user's name. The second user sees the toast on the chat page, with no room open or in another room.
- Private room names must look like `room-<id>` (for example `room-1`), as authorized in `routes/channels.php`.

## 9. How this app works

### Overview

This app is the Laravel 13 skeleton with Blade views and plain JavaScript, and it uses Fortify for login and registration. In the browser it uses Ably's Laravel Echo (`@ably/laravel-echo`). Echo is Laravel's JavaScript library for listening to broadcast channels. It has the same chat features as the other apps: public rooms for guests, and private rooms, presence, typing and an Online count for signed-in users. It is the one app in this demo that uses Echo without a front-end framework: it shows the plain setup, with server-rendered pages and no client-side navigation, next to the three Inertia apps.

### How pages are rendered

- Every page is a Blade view that Laravel renders on the server: `/` (`resources/views/welcome.blade.php`) and Fortify's login and register pages (`resources/views/auth/`).
- There is no server-side rendering of JavaScript, and no SSR server to run.
- On each page load, `resources/js/app.js` starts Echo and builds the chat UI in the browser. Room tabs are state inside the page, not navigation.
- There is no client-side navigation.

### Signing in and out

Signing in, registering and signing out are ordinary form posts followed by a full page load (Fortify redirects to `/`). Each page load opens a fresh Echo connection with the current identity, and the Ably client closes the previous connection when the page unloads (its `closeOnUnload` option, on by default).

### Realtime with Echo

- `resources/js/echo.js` creates `window.Echo`. The chat code is in `resources/js/chat/`.
- Messages to public rooms are sent with `fetch` to `/api/public-event`, with the page's CSRF token. Laravel broadcasts them to Ably.
- Messages to private rooms are client events (whispers) that go from browser to browser. Each private room also has a "Send via server (to others)" checkbox, off by default and not remembered. When it is on, Send posts the message with `fetch` to `/api/private-event`, with the CSRF token and the connection's socket id (`window.Echo.socketId()`) in the `X-Socket-Id` header, and Laravel broadcasts it to the other members with `toOthers()`. The sender is left out of that broadcast, so it adds its own gray "You" line, marked "(sent to others via server)", when the request succeeds. If the request fails, a dialog shows and the draft stays. Send is disabled, with a hint, while the box is ticked and the connection has no socket id yet.
- Everyone else in the room, including your other tabs, sees the server-sent message as a bold line. That line has no author, because `PrivateMessageEvent` carries only the room name and the text.

### Inviting someone to a room

- The Online list is a panel under the connection bar on the chat page. It shows everyone who is signed in, one row per person (not you), from the same `room-online` presence channel that gives the "Online: N" count. With a private room open, each person who is not in that room has an Invite button, and people who are show "in <room>". With no private room open, or a public room showing, the list shows names and a hint, and a guest sees no list at all.
- Invite posts `user_id` and the room name to `POST /api/room-invite`, which needs a signed-in user (`auth`) and is throttled (`throttle:10,1,invite`, a limit of its own). The button then says Invited, and a line under the list says "Invited <name> to <room>". It goes back to Invite after 30 seconds, or at once when the person joins the room. If the request fails, the usual error dialog shows.
- The server sends a Laravel notification, `RoomInvite`, through the `broadcast` channel to the private channel `App.Models.User.{id}`. Broadcast notifications are queued by default; `RoomInvite` uses `onConnection('sync')` so it is published during the request and no queue worker is needed. The channel is authorized for its owner only (`routes/channels.php`), and the token allows subscribing only.
- The browser listens with `Echo.private('App.Models.User.<id>').notification(callback)` (`resources/js/chat/invite.js`), checks the notification's `type`, and shows the toast in a host element in the page. Do not disturb calls `stopListeningForNotification(callback)` and registers the same callback again with `notification(callback)` when it is turned off. Echo does not guard against registering a listener twice, so `invite.js` keeps a flag. The Online list is in `resources/js/chat/online.js`, the only module that subscribes to `room-online`: Echo's `here()` only runs on presence events, so a second subscriber would get nothing until the next one.
- Do not disturb is a checkbox next to the connection status. It is off by default and not remembered (a reload turns it off). While it is on, the app stops listening, so invites that arrive meanwhile are dropped, not kept for later. The state next to the checkbox reads "Invites: connecting..." until the user channel is attached, then "Invites: on" or "Invites: off (do not disturb)". The sender is not told whether the invitee has Do not disturb on: by design, the invite is simply dropped.
- Guests never open the user channel. Their page has no Online list, no Do not disturb and no invite state.
- Known limit: any signed-in user can invite any existing user to any valid private room name (`room-<id>`). The limits are the throttle (10 invites a minute per sender) and the recipient's Do not disturb. "Not in the room" is decided in the browser from the room's presence, because the server cannot see presence, so inviting someone who is already there is harmless: Join just opens the room's tab.

## 10. Browser tests for this app

The Playwright tests in [`../../e2e`](../../e2e) run the chat journeys against this app with a temporary Ably sandbox app, so they need no Ably key. Set the app up first (step 2). The run stops if the app has a running Vite dev server (`public/hot`) or a cached configuration (`bootstrap/cache/config.php`); see the [browser test README](../../e2e/README.md).

```sh
cd ../../e2e
npm ci
npx playwright install chromium
node run.mjs --apps blade
```

See [`../../e2e/README.md`](../../e2e/README.md) for the details. The run rebuilds this app's assets. To watch and run the tests interactively, add `--ui` (see [Run the tests from the Playwright UI](../../e2e/README.md#run-the-tests-from-the-playwright-ui)).

## 11. Troubleshooting

- **`Cannot find package 'react'` when `composer dev` starts**: npm 11.6.2's `npm install` rewrites `package-lock.json` and drops a package that `@laravel/multiplex` needs (`@laravel/multiplex` is the tool behind `composer dev`; this app itself doesn't use React). `npm ci` installs whatever `package-lock.json` says, so a lockfile that npm 11.6.2 already damaged must be restored first: `git status --short package-lock.json` prints nothing if it is unchanged, and `M package-lock.json` if it was modified. In this folder, run `git checkout HEAD -- package-lock.json`, delete the `node_modules` folder, then run `npm ci --ignore-scripts` and `npm run build`. To avoid it, update npm (`npm install -g npm@latest`) or use the latest Node 22, 24 or 26 release: npm 11.6.2 ships with Node 25.0 to 25.3 and with Node 24.11.1 to 24.13.0.
- **`npm run build` or `composer dev` is rejected, or the Vite process fails to start**: check `node --version`. This app needs Node 22.13 or later (see Requirements).
- **The Ably key or the broadcaster is not picked up**: the configuration is probably cached. Run `php artisan config:clear`, and check `php artisan config:show broadcasting`.
- **Pages load no styles or scripts after the dev server stopped**: delete `public/hot`.
- **The port is in use**: another process is using the app's port. Because `SERVER_PORT` is set in `.env`, `php artisan serve` does not pick another port by itself: stop the other process, or change `SERVER_PORT` (and `APP_URL`) in `.env`.
- **No log viewer in `composer dev`**: Pail only starts where PHP has the `pcntl` extension. The app works without it; read `storage/logs/laravel.log` instead.
