# Chat app: Svelte

The Laravel 13 Svelte app of this demo. See the [root README](../README.md) for how to set it up and run it.

## How this app works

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
- The Ably connection is created by the first Echo hook that runs (a hook is a function a component calls to use Echo, for example to join a channel). The hooks skip server-side rendering, so the server never opens an Ably connection.
- The public rooms are on the welcome page, so guests can use them. The Online list is in the signed-in layout, and the private rooms are on the dashboard, so they only exist while someone is signed in.

### Server-side rendering settings

`config/inertia.php` has SSR enabled, with the production renderer at `http://127.0.0.1:13714`. In development, Laravel uses the renderer built into the Vite dev server instead. There is no separate SSR entry file: the Inertia Vite plugin builds it from `resources/js/app.ts`. This is the starter kit's default, and the app keeps it so it stays as generated.

### Running server-side rendering

- In development, `composer dev` runs the web server, the queue worker, a log viewer (Pail, where supported) and Vite. Vite also renders pages on the server, so there is nothing else to start.
- In production, run `npm run build:ssr`, then `php artisan inertia:start-ssr` (a Node process) next to the web server.
- If the renderer can't be reached, Laravel sends the page without server HTML and the browser renders it, so the app still works.
