# Chat app: Blade

The Laravel 13 Blade app of this demo. See the [root README](../README.md) for how to set it up and run it.

## How this app works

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
