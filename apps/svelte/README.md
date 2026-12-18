# Chat app: Svelte

The Laravel 13 Svelte app of this demo: the official Svelte starter kit, kept as generated, with Inertia 3, Fortify for sign-in and Ably's Laravel Echo adapter (`@ably/laravel-echo-svelte`). It runs at http://127.0.0.1:8003. For the other apps and the repository layout, see the [root README](../../README.md).

## 1. Requirements

- PHP 8.3 or later with the `pdo_sqlite` extension, and Composer 2. The app requires `^8.3` (`composer.json`); 8.3, 8.4 and 8.5 are tested.
- Laravel 13 (`laravel/framework` `^13.17`). Composer installs it.
- Node.js 24 (the version in `.nvmrc`; with nvm, run `nvm install` once in this folder (it installs and switches to the latest Node 24), then `nvm use` in each new terminal) or another supported version (`^22.18.0`, `^24.11.0` or `>=26.0.0`), with npm. This is the range of the starter kit's build tool, Vite+ (the `engines` field of `vite-plus`, in `node_modules/vite-plus/package.json`; the app's own `package.json` has none); Node 23 and 25 are not supported.
- An [Ably API key](https://faqs.ably.com/setting-up-and-managing-api-keys).

## 2. Set up

Quick start: `composer setup`, then configure Ably (step 3), then `composer dev` (step 4).

From the repository root:

```sh
cd apps/svelte
composer setup
```

If you ran `npm install` (or an older `composer setup`) in this folder before, check that `package-lock.json` is unchanged first: `git status --short package-lock.json` should print nothing. If it is listed as modified, restore it with `git checkout HEAD -- package-lock.json` before running `composer setup`.

`composer setup` runs, in order: `composer install`; copy `.env.example` to `.env` if there is no `.env`; `php artisan key:generate`; `php artisan migrate --force --seed` (this also creates the SQLite database file and the demo users); `npm ci`; and `npm run build`.

`composer setup` installs the JavaScript packages with `npm ci`, which installs exactly what `package-lock.json` lists and never changes it. To add packages later, use npm 10, or npm 11.6.3 or later: npm 11.6.2 rewrites `package-lock.json` (see [Troubleshooting](#11-troubleshooting)).

### Manual setup

To run the steps yourself, in this folder:

```sh
composer install
cp .env.example .env   # skip if you already have a .env
php artisan key:generate
php artisan migrate --seed
npm ci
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

`.env.example` already sets the app's URL and port (`APP_URL`, `SERVER_PORT=8003`). Keep the key on the server: the browser only gets short-lived tokens from `/broadcasting/auth`.

Optional broadcaster settings are in `.env.example`, commented out, with their defaults: `ABLY_TOKEN_EXPIRY`, `ABLY_DISABLE_PUBLIC_CHANNELS`, `ABLY_SYNC_SERVER_TIME` and `ABLY_GUEST_ID_PREFIX`. `ABLY_ENDPOINT` and `VITE_ABLY_ENDPOINT` are optional. Leave them unset to use Ably's default production endpoint, or set both to the same value to use a custom endpoint, such as a dedicated cluster or your own domain ([Ably docs](https://ably.com/docs/platform/account/enterprise-customization)). `VITE_ABLY_ENDPOINT` is compiled into the JavaScript, so rebuild (`npm run build`, or `npm run build:ssr` for the SSR build) after changing it. Ably's SDKs have no default fallback hosts for a custom domain, and this demo does not configure any (see [ably/laravel-broadcaster#89](https://github.com/ably/laravel-broadcaster/issues/89)). The [browser tests](#10-browser-tests-for-this-app) set both to the Ably sandbox themselves.

Don't run `php artisan install:broadcasting --ably`: it sets up Laravel's Pusher-compatible Ably driver, which this Echo doesn't use, and it edits `.env`. The app wires the broadcaster by hand instead.

## 4. Run in development

```sh
composer dev
```

This runs `php artisan dev`, which starts the web server (`php artisan serve`, on `SERVER_PORT`), the queue worker (`queue:listen`), Pail (the log viewer, only where PHP has the `pcntl` extension) and `npm run dev` (the Vite dev server, which also renders pages on the server in development). Open http://127.0.0.1:8003.

Alternatively, run `php artisan serve` and `npm run dev` in two terminals.

## 5. Run in production

1. Stop `composer dev` and delete `public/hot` if it is still there: while it exists, Laravel loads assets from the stopped Vite server and sends server-side rendering to Vite.
2. In `.env`, set `APP_ENV=production` and `APP_DEBUG=false`.
3. Build the assets with server-side rendering: `npm run build:ssr`. (`npm run build` builds without it.)
4. Serve the app with a web server, or with `php artisan serve`.
5. In a second terminal, start the SSR renderer, a Node process, next to the web server:

    ```sh
    php artisan inertia:start-ssr
    ```

    It listens at http://127.0.0.1:13714, the URL in `config/inertia.php`. If it is not running, Laravel sends the page without server HTML and the browser renders it, so the app still works.

With `APP_ENV=production` the starter kit changes two things. Every new password (on `/register`, and when a password is reset or changed) must have 12 or more characters, mixed case, a number and a symbol, and must not appear in a known data breach. And destructive database commands such as `php artisan migrate:fresh` are blocked. To go back to development, set `APP_ENV=local` and `APP_DEBUG=true` again.

A queue worker is not needed for the chat: the message events are `ShouldBroadcastNow`, so they are sent at once (`app/Events`).

## 6. Users and sign-in

- Guests use `/`. Signed-in users use `/dashboard`, which needs a verified email address.
- Run `php artisan db:seed` to create verified users, but only with `APP_ENV=local` (in other environments it creates none): `test@example.com` with the password `password`, and `alice@test.com` and `bob@test.com` with the password `1234`. `composer setup` runs the seeder for you. Existing users are left alone, so it is safe to run again.
- To create a second verified user, run:

    ```sh
    php artisan tinker --execute "App\Models\User::factory()->create(['name' => 'B', 'email' => 'b@example.com'])"
    ```

    The password is `password`.

- Or register on `/register`: the verification link is written to `storage/logs/laravel.log` (the app uses `MAIL_MAILER=log`). Open that link in the same browser where you registered (you must be signed in) to verify the address.

## 7. Stop and reset

- Press Ctrl+C in the terminal that runs `composer dev`.
- In production, stop the web server (Ctrl+C in the terminal running `php artisan serve`, or stop your own server) and the SSR renderer (Ctrl+C in its terminal, or `php artisan inertia:stop-ssr`).
- To reset the database, run `php artisan migrate:fresh --seed` (with `APP_ENV=local`; the starter kit blocks it in production).
- If the configuration was ever cached (`php artisan config:cache` or `optimize`), run `php artisan config:clear` after editing `.env`, otherwise the old values stay in use.
- If the Vite dev server was stopped abruptly, delete `public/hot`: while it exists, pages keep loading assets from the stopped dev server.

## 8. Tips for testing by hand

- Use two browser profiles (or two browsers) for two users: a profile has one session per site, and browsers don't separate cookies by port.
- Create a second user as described in [Users and sign-in](#6-users-and-sign-in).
- To see the token renewed, set `ABLY_TOKEN_EXPIRY=60` in `.env` and run `php artisan config:clear`, then reload the page and watch the Network tab in DevTools: a new `/broadcasting/auth` request is made about every minute while the status stays connected.
- To see the reconnection, set the network to offline in the browser's DevTools: the status goes to reconnecting, and back to connected when you go online.
- Private room names must look like `room-<id>` (for example `room-1`), as authorized in `routes/channels.php`.

## 9. How this app works

### Overview

This app is Laravel 13 with the official Svelte starter kit, kept as generated: Inertia 3 and Svelte for the pages, Fortify for sign-in and registration, and Laravel Echo with Ably's adapter (`@ably/laravel-echo-svelte`). Guests can use public rooms. Signed-in users also get private rooms with presence and typing indicators, and a list of who is Online.

### How pages are rendered

Each page is a Svelte component that Laravel returns with `Inertia::render`. The app is a hybrid: server-rendered for the first paint, then a single-page app.

| Step            | What happens                                                                                                                                                |
| --------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1. First visit  | Laravel asks the server-side renderer for the page's HTML (server-side rendering, SSR) and sends it.                                                        |
| 2. Hydration    | The browser attaches Svelte to that HTML (hydration), so the page becomes interactive without being drawn again.                                            |
| 3. Later visits | Links and forms are Inertia visits: the next page's data comes back as JSON, the page is swapped in place and the URL is updated, with no full page reload. |

The first request gets real HTML, and later navigation is fast and keeps the realtime connection open.

### Signing in and out

Signing in (it lands on `/dashboard`), registering and signing out (it goes back to `/`) are Inertia visits, so the page does not reload. The tab keeps its one Ably connection across visits. Signing out unmounts the signed-in layout and the dashboard, so their hooks leave the private rooms and the Online channel. Signing in as someone else in the same tab works without a reload.

### Realtime with Echo

- Echo is configured once in `resources/js/app.ts` with `configureEcho`, which only stores the settings.
- The Ably connection is created by the first Echo hook that runs (a hook is a function a component calls to use Echo, for example to join a channel). Echo runs only in the browser, so the server never opens an Ably connection (see [Server-side rendering](#server-side-rendering)).
- The public rooms are on the welcome page, so guests can use them. The Online list is in the signed-in layout, and the private rooms are on the dashboard, so they only exist while someone is signed in.
- Messages to private rooms are client events (whispers) that go from browser to browser. Each private room also has a "Send via server (to others)" checkbox, off by default and not remembered. When it is on, Send posts the message with `useHttp` to `/api/private-event`, with the connection's socket id (`useSocketId`) in the `X-Socket-Id` header, and Laravel broadcasts it to the other members with `toOthers()`. The sender is left out of that broadcast, so it adds its own gray "You" line, marked "(sent to others via server)", when the request succeeds. If the request fails, a dialog shows and the draft stays. Send is disabled, with a hint, while the box is ticked and the connection has no socket id yet.
- Everyone else in the room, including your other tabs, sees the server-sent message as a bold line. That line has no author, because `PrivateMessageEvent` carries only the room name and the text.
- Signing in from the Welcome page's Log in link does not reload the page, so the open Ably connection, which started as a guest, switches to the user. Ably does not let a connection change its client ID, so ably-js prints a warning in the console, "Connection state: failed ... mismatched clientId for existing connection (40102)", and it can print one more for each attached channel. This is expected: Echo reconnects as the user within a few seconds and re-attaches the channels, and your `error()` callbacks are not called for it. See [Echo's note](https://github.com/ably-forks/laravel-echo/blob/89d773c954a18218ab4c1084dea6afa887347761/UPDATING.md#ablys-console-lines-during-a-login-or-user-switch).

### Inviting someone to a room

- The Online list is a card next to the room panes on the dashboard. It shows everyone who is signed in, one row per person (not you), from the same `room-online` presence channel that gives the "Online: N" count. With a private room open, each person who is not in that room has an Invite button, and people who are show "in <room>". With no private room open, or a public room showing, the list shows names and a hint, and a guest sees no list at all. You appear in other users' Online lists while you are on the dashboard or settings pages (the app layout); on the Welcome page you still receive invites, but others cannot invite you from their list.
- Invite posts `user_id` and the room name to `POST /api/room-invite`, which needs a signed-in user (`auth`) and is throttled (`throttle:10,1,invite`, a limit of its own). The button then says Invited, and a line under the list says "Invited <name> to <room>". It goes back to Invite after 30 seconds, or at once when the person joins the room. If the request fails, the usual error dialog shows.
- The server sends a Laravel notification, `RoomInvite`, through the `broadcast` channel to the private channel `App.Models.User.{id}`. Broadcast notifications are queued by default; `RoomInvite` uses `onConnection('sync')` so it is published during the request and no queue worker is needed. The channel is authorized for its owner only (`routes/channels.php`), and the token allows subscribing only.
- `useEchoNotification(() => 'App.Models.User.<id>', callback, 'App.Notifications.RoomInvite')` from `@ably/laravel-echo-svelte` listens for invites; its type argument filters on the notification's `type`. Do not disturb calls the rune's `stopListening()`, and `listen()` when it is turned off. The rune calls the callback it was given, so the callback reads nothing but its argument and module-level values. The toast is a svelte-sonner `toast.custom` (`components/chat/InviteToast.svelte`; svelte-sonner types the component as a Svelte 4 class, so `InviteListener.svelte` casts it). The listener is mounted once, in a small app of its own that `withApp` in `resources/js/app.ts` starts beside the pages, together with the Toaster (the layouts no longer have one), so it stays subscribed on every page, Welcome and settings included, and goes when the user signs out. The Online list shares what `OnlineMembers` and the private rooms report through small `$state` stores (`lib/online.svelte.ts`, `lib/invite.svelte.ts`); each channel still has exactly one `usePresenceChannel` subscription. Join opens the room: from another page the app goes to the dashboard first.
- Do not disturb is a checkbox next to the connection status. It is off by default and not remembered (a reload turns it off). While it is on, the app stops listening, so invites that arrive meanwhile are dropped, not kept for later. The Do not disturb checkbox is in the layout's header row and on Welcome, and shows "Invites: connecting...", "Invites: on" or "Invites: off (do not disturb)". The sender is not told whether the invitee has Do not disturb on: by design, the invite is simply dropped.
- Guests never open the user channel. Their page has no Online list, no Do not disturb and no invite state.
- Known limit: any signed-in user can invite any existing user to any valid private room name (`room-<id>`). The limits are the throttle (10 invites a minute per sender) and the recipient's Do not disturb. "Not in the room" is decided in the browser from the room's presence, because the server cannot see presence, so inviting someone who is already there is harmless: Join just opens the room's tab.
- Known limit: going back and forth between Welcome and the dashboard (Welcome → dashboard → Welcome → dashboard) can log an Ably detach error (90001) while the layout's Online presence channel is left and rejoined. This is a known ably-js issue: https://github.com/ably/ably-pubsub-js/issues/361. Invites are not affected, because the invite listener stays subscribed.

### Server-side rendering

Echo runs only in the browser: it needs a browser connection to Ably, and like upstream Laravel Echo, the adapter's runes are not built for server-side rendering (see the [adapter's README](https://github.com/ably-forks/laravel-echo/blob/cbb2b19aa452b69fff87a85e57dd5ce0ebdc9337/packages/svelte/README.md#server-side-rendering)). So the app follows the upstream setup:

- `configureEcho` in `resources/js/app.ts` is guarded with `typeof window !== 'undefined'`, so the server never configures Echo.
- The row with the connection status, the Do not disturb checkbox and (in the app layout) the Online count renders inside Inertia's [`WhenMounted`](https://inertiajs.com/docs/v3/advanced/server-side-rendering#client-only-components), so it appears once the page has mounted in the browser and is not in the server's HTML. The chat rooms open on a user action, so they never render on the server. The rest of each page is still rendered on the server.
- `config/inertia.php` has the `ssr.throw_on_error` key ([Inertia docs](https://inertiajs.com/docs/v3/advanced/server-side-rendering#throwing-on-error)), set by `INERTIA_SSR_THROW_ON_ERROR` and off by default, so a failing server render falls back to rendering in the browser. The browser tests turn it on, so a page whose server render throws fails its test.

### Server-side rendering settings

`config/inertia.php` has SSR enabled, with the production renderer at `http://127.0.0.1:13714`. In development, Laravel uses the renderer built into the Vite dev server instead. There is no separate SSR entry file: the Inertia Vite plugin builds it from `resources/js/app.ts`. This is the starter kit's default, and the app keeps it, adding only the `throw_on_error` key described above.

### Running server-side rendering

- In development, `composer dev` runs the web server, the queue worker, a log viewer (Pail, where supported) and Vite. Vite also renders pages on the server, so there is nothing else to start.
- In production, run `npm run build:ssr`, then `php artisan inertia:start-ssr` (a Node process) next to the web server.
- If the renderer can't be reached, Laravel sends the page without server HTML and the browser renders it, so the app still works (unless `INERTIA_SSR_THROW_ON_ERROR=true`).

## 10. Browser tests for this app

The Playwright tests in [`../../e2e`](../../e2e) run the chat journeys against this app with a temporary Ably sandbox app, so they need no Ably key. Set the app up first (step 2). The run stops if the app has a running Vite dev server (`public/hot`) or a cached configuration (`bootstrap/cache/config.php`); see the [browser test README](../../e2e/README.md).

```sh
cd ../../e2e
npm ci
npx playwright install chromium
node run.mjs --apps svelte
```

See [`../../e2e/README.md`](../../e2e/README.md) for the details. The run builds the assets and the server-side rendering bundle with `npm run build:ssr`, starts the SSR renderer on `http://127.0.0.1:13714` with `INERTIA_SSR_THROW_ON_ERROR=true`, and stops it when the tests end; it then rebuilds both for production with `npm run build:ssr` (unless you pass `--keep-build`). Stop your own SSR renderer first (`php artisan inertia:stop-ssr`): the run does not start while something answers on that port. To watch and run the tests interactively, add `--ui` (see [Run the tests from the Playwright UI](../../e2e/README.md#run-the-tests-from-the-playwright-ui)).

## 11. Troubleshooting

- **`Cannot find package` (imported from `@laravel/multiplex`) when `composer dev` starts**: npm 11.6.2's `npm install` rewrites `package-lock.json` and drops a package that `@laravel/multiplex` needs (`@laravel/multiplex` is the tool behind `composer dev`; this app itself doesn't use React). `npm ci` installs whatever `package-lock.json` says, so a lockfile that npm 11.6.2 already damaged must be restored first: `git status --short package-lock.json` prints nothing if it is unchanged, and `M package-lock.json` if it was modified. In this folder, run `git checkout HEAD -- package-lock.json`, delete the `node_modules` folder, then run `npm ci` and `npm run build`. To avoid it, update npm (`npm install -g npm@latest`) or use the latest Node 22, 24 or 26 release: npm 11.6.2 ships with Node 25.0 to 25.3 and with Node 24.11.1 to 24.13.0.
- **`npm run build` or `npm run dev` is rejected**: check `node --version`. The build tool (Vite+) needs Node 22.18 or later in the 22 line, 24.11 or later in the 24 line, or Node 26 or later; Node 23 and 25 are not supported (see Requirements).
- **The Ably key or the broadcaster is not picked up**: the configuration is probably cached. Run `php artisan config:clear`, and check `php artisan config:show broadcasting`.
- **Pages load no styles or scripts after the dev server stopped**: delete `public/hot`.
- **The port is in use**: another process is using the app's port. Because `SERVER_PORT` is set in `.env`, `php artisan serve` does not pick another port by itself: stop the other process, or change `SERVER_PORT` (and `APP_URL`) in `.env`.
- **No log viewer in `composer dev`**: Pail only starts where PHP has the `pcntl` extension. The app works without it; read `storage/logs/laravel.log` instead.
