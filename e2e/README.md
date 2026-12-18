# Browser tests

Playwright tests that drive the chat apps in a real browser, with two users in two separate browser contexts, against a throwaway Ably sandbox app.

## Running the tests

You need PHP 8.3 or later, Composer, and Node.js 22.18 or later, within the range the apps' Vite tooling supports (see the `engines` in each app's `package.json` and in its Vite packages).

```sh
# once, for each app you want to test (blade, react, vue or svelte)
cd apps/blade        # or react, vue, svelte
composer install
npm ci

# once, for the tests
cd ../../e2e
npm ci
npx playwright install chromium   # explicit, because npm may skip install scripts

# every time
node run.mjs --apps blade
```

`--apps` takes a comma-separated list of the apps that have a file in [`apps/`](apps); without it, every app in the repository that has such a file is tested. Any other argument goes to Playwright, for example `node run.mjs --apps blade --grep "public room"`. Set `E2E_PHP` if PHP is not `php` on your path.

`e2e/apps/` holds the app definitions: `e2e/apps/<app>.ts` describes the app in `apps/<app>`. It is a different folder from the repository's top-level `apps/`, which holds the apps themselves.

There is nothing to put in any `.env` file: the run needs no Ably key of its own, and it never reads or writes your `.env`.

The run rebuilds the app's assets against the sandbox, and rebuilds them for production when it ends. Run it in a fresh clone or a `git worktree` if you want to keep your own build, or pass `--keep-build` to skip the final rebuild (the app then keeps pointing at the sandbox until you run `npm run build`, or `npm run build:ssr` in the React, Vue and Svelte apps, again). The run stops if the app has a running Vite dev server (`public/hot`) or a configuration cache (`bootstrap/cache/config.php`).

### Server-side rendering

The React, Vue and Svelte apps render their pages on the server (`ssr: true` in their file in [`apps/`](apps)), and the run tests them that way. For each of them it builds with `npm run build:ssr` (the browser assets and the server bundle in `bootstrap/ssr`), starts the Inertia SSR server with `php artisan inertia:start-ssr` ([Inertia docs](https://inertiajs.com/docs/v3/advanced/server-side-rendering#running-the-ssr-server)), waits until its health check at `http://127.0.0.1:13714/health` succeeds, and stops the server with `php artisan inertia:stop-ssr` when the app's tests end. It also sets `INERTIA_SSR_THROW_ON_ERROR=true` ([`throw_on_error`](https://inertiajs.com/docs/v3/advanced/server-side-rendering#throwing-on-error)), so a page whose server render throws fails its test instead of quietly falling back to rendering in the browser. The three apps share that port, so they run one after another, and the run does not start while something already answers there: stop your own renderer first (`php artisan inertia:stop-ssr`). The Blade app has no server-side rendering: it is built with `npm run build`, and the server-side rendering checks do not run for it.

## Run the tests from the Playwright UI

Playwright's UI mode is an interactive test runner: it lists every test, runs the ones you pick, and shows each step with a timeline and a DOM snapshot you can inspect. It is the nearest thing to the Cypress test runner and is a good way to demo the journeys.

```sh
cd e2e
node run.mjs --apps blade --ui                     # a desktop window
node run.mjs --apps blade --ui-port=8080           # a web page at http://localhost:8080
node run.mjs --apps blade --ui-port=8080 --headed  # also opens real browser windows while a test runs
E2E_SLOWMO=500 node run.mjs --apps blade --ui-port=8080 --headed   # and slows every action by 500 ms (unset means no delay)
```

1. Start it with one of the commands above. The run creates the sandbox app, resets the database and builds the assets first, which takes a minute. Then it prints `Listening on http://localhost:8080` (with `--ui` the window opens by itself).
2. Find a test in the list on the left. Tests are grouped by file (`auth.spec.ts`, `journeys.spec.ts`, `navigation.spec.ts`, `private.spec.ts`, `public.spec.ts`, and `ssr.spec.ts` in the React, Vue and Svelte apps) and named after the journeys in this README. The filter box narrows the list.
3. Press the play button next to a test, a file, or the toolbar button (F5) to run everything. The "watch" eye re-runs the tests when a test file changes.
4. Watch it. The timeline at the top and the action list show each step as it happens. Click a step to see the page before and after it, and to read the locator, the log, the console and the network calls. Every journey uses two users in two separate browser contexts, and the action list shows the steps of both.
5. For real browser windows, start with `--headed` (see the commands above). Each context then opens its own window, on the machine that runs the tests.
6. Stop with Ctrl+C in the terminal (or by closing the window with `--ui`).

Things to know:

- `--ui` opens a window on the machine that runs the tests. `--ui-port=<port>` serves the same UI as a web page and opens it in your browser; for a live demo, use that or `--ui` on the presenting machine. `--ui-host=0.0.0.0` makes the page reachable from the network, and anyone who can reach it can run code on your machine, so only use it on a network you trust. UI mode has no "Show browser" switch in Playwright 1.65; `--headed` is how you get real windows.
- Stopping cleans up like a normal run: the sandbox app is deleted, the app server (and the SSR server, for React, Vue and Svelte) is stopped, and the assets are rebuilt for production unless you passed `--keep-build`. The sandbox app lives for the whole session, so there is no time limit on the session.
- Use one app at a time. With `--apps blade,svelte --ui` the second app's UI only opens after you close the first app's window; Ctrl+C stops the whole run.
- The tests run one at a time, because the "Online" list is shared by everyone signed in to an app. The two leave-and-rejoin journeys and the Welcome-and-dashboard round trip (journey 27) are marked as skipped (`fixme`) until [the ably-js issue](https://github.com/ably/ably-pubsub-js/issues/361) is fixed.
- Going back and forth between Welcome and the dashboard in the starter-kit apps can log an Ably detach error (90001) while the layout's Online presence channel is left and rejoined; the other journeys avoid that round trip, and journey 27 is the one that makes it. This is the same known ably-js issue, https://github.com/ably/ably-pubsub-js/issues/361. Invites are not affected, because the invite listener stays subscribed.
- `--debug` and the other Playwright options go through as well, for example `--grep`.
- After the session, `npx playwright show-report` opens the HTML report of the last run you started in the UI (each run replaces it).

## How it works

- `run.mjs` creates one Ably sandbox app per app and run, and deletes it at the end, also when you stop the run with Ctrl+C. The app is MAU-enforced, which means only identified clients can connect; that is what the v2 libraries are built for. Guests still connect, because the broadcaster gives every guest a client id.
- The sandbox key lives only in the environment of the processes that `run.mjs` starts. No file ever contains it, and it is never logged.
- The app is configured through that environment alone: a random `APP_KEY`, `BROADCAST_CONNECTION=ably`, `ABLY_KEY`, and `ABLY_ENDPOINT=nonprod:sandbox`. It uses its own database, `database/e2e.sqlite`, which `migrate:fresh` resets before each run; your development database is not touched.
- The app reads the sandbox endpoint in two places. On the server, `config/broadcasting.php` passes `ABLY_ENDPOINT` to the broadcaster. In the browser, the Echo setup passes `VITE_ABLY_ENDPOINT`, which is set during the build. When they are not set, both use production Ably, so the apps behave as before.
- Every browser context checks the key. The token each context gets from `/broadcasting/auth` must have been signed with the sandbox key. If it was not, the test fails with a message saying so: the app was probably running with a configuration cache or an `.env` that overrides the environment. A context that has an uncaught page error also fails its test. Browser console errors are attached to the test report, and any console error fails the test unless the test allowed it with `allowConsoleErrors` (only the room-name format journey does, for the 403 it provokes on purpose). The Ably "suspended" error is never allowed.
- Every app has its own port, set in its file in [`apps/`](apps) (Blade uses 18000), so the tests never talk to a development server on the usual ports. The server is always started fresh and never reused.
- Waits are tight on purpose, since delivery takes about a second: 5 s for messages, presence lines, counts and dialogs, and 10 s where a fresh connection or a token-authenticated channel attach is involved (the `connected` status, "Subscribed to ...", and the member count right after a fresh join, because the first presence sync is the slowest step). On CI, each test gets up to two retries: a test that passes on a retry passes the run but is reported as flaky (a warning annotation on the workflow run, and in the HTML report), and a test that fails every attempt fails the run.
- Each test uses its own users and room names (unique across workers too: Playwright starts a new worker after a failure), and the tests run one at a time, because the "Online" list is shared by everyone signed in to an app.
- In the apps that render on the server, a form can be submitted before the page has hydrated, which makes it a plain form post, so the sign-in step retries the whole sign-in until it lands on the chat page ([`toPass`](https://playwright.dev/docs/test-assertions#expecttopass)).
- `npm run typecheck` type-checks the specs, the support files and the app definitions with `tsc` (`tsconfig.json`, with the Node types from `@types/node`); it runs no tests.
- To add an app, add its file to [`apps/`](apps): its port, the page a signed-in user lands on, a signed-in page that is not the chat page (`awayPath`, if it has one), the signed-in pages in the order they link to each other (`signedInPaths`), the selectors for the login form and the logout menu, and `ssr: true` if it renders on the server. The tests are the same for every app.

## What these tests cover

Each journey below is one test, and the test title uses the journey's wording. Every journey runs against each app (Blade, React, Vue and Svelte) on a fresh Ably sandbox app. "Home" is `/` for every app. "The chat page" is `/` in the Blade app and `/dashboard` in the starter-kit apps. Users A and B are two separate browsers (Playwright contexts) with their own cookies. Room names are unique per run. The invite journeys give their users unique names too, so a person's row and toast can be found by name; the texts below still say Alice and Bob.

A full run reports 25 passed and 2 skipped for Blade, and 29 passed and 3 skipped for each of React, Vue and Svelte (including the four [server-side rendering checks](#server-side-rendering-checks)).

### 1. A guest broadcasts to a public room
*As a guest, I want to broadcast a message to a public room so that everyone in that room sees it.*
- Steps: guests A and B open home and wait for the connection status `connected`. Both join the same public room. A broadcasts a message.
- Expected: both get the room tab and "Subscribed to public room <room>". Both show the broadcast exactly once. Then B replies, and both show the reply exactly once.

### 2. A guest re-joins a public room they are already in
*As a guest, when I join a public room I'm already in, I want the existing tab reused, not a duplicate.*
- Steps: A and B join the same public room. A broadcasts. A joins the same room again. A broadcasts again.
- Expected: A still has one tab for the room, and it is the active one. On both A and B, each message shows exactly once, and a reply from B shows once on both.

### 2b. A guest leaves a public room and joins it again
*As a guest, when I leave a public room and join it again, I want each new message to show once, with nothing left over from my first visit.*
- Steps: A and B join the same public room. A clicks "Leave room" in that tab, so the tab is gone. A joins the same room again and gets "Subscribed to public room <room>". B broadcasts a message.
- Expected: A shows B's message exactly once, so no listener or subscription from the first join is left behind. B also shows it exactly once. A's own message after the rejoin shows once on both.
- Skipped for now: fails until ably-js waits for a pending detach before attaching (spec RTL4h): https://github.com/ably/ably-pubsub-js/issues/361

### 3. A registered user signs in
*As a registered user, I want to sign in and land on the chat with a live connection.*
- Steps: A opens `/login`, enters their email and password, and submits.
- Expected: A lands on the chat page in full (signed-in) mode, the connection status reaches `connected`, and "Online: 1" shows.

### 4. A signed-in user joins a private room and sees another member join
*As a signed-in user, I want to join a private room and see who else is there.*
- Steps: A and B sign in. A joins a private room and gets "Subscribed to private room <room>". Then B joins the same room.
- Expected: A shows "B joined the room". Both show "Members in chat: 2". Both member lists contain A and B. Presence is asserted only from another member's point of view, never from a user's own join.

### 5. A second member sees my messages in a private room
*As a signed-in user in a private room, I want my messages to reach the other members.*
- Steps: A and B are in the same private room. A sends a message.
- Expected: A shows "A: <message>" exactly once, and B shows it exactly once. B's reply shows once on both.

### 6. A signed-in user leaves a private room
*As a signed-in user, I want to leave a private room. The others should see me go, and my other rooms should keep working.*
- Steps: A and B are in the same private room. A and B are also in the same public room. A switches to the private tab and clicks "Leave room". B broadcasts in the public room.
- Expected: B shows "A left the room" and "Members in chat: 1". A no longer has the private tab. B's member list no longer has A, and "Online: 2" stays on both. A's connection stays `connected`. A's public tab still receives B's broadcast, and B receives A's.

### 7. The online count drops when another user signs out
*As a signed-in user, I want to see how many users are online, including when someone leaves.*
- Steps: A and B sign in. A shows "Online: 2". B signs out from the user menu.
- Expected: A shows "Online: 1". B is back on home as a guest with no Online count, and the status reaches `connected` for both A and B.

### 8. A guest who tries to join a private room is invited to register
*As a guest, when I try to join a private room, I want to be told to register.*
- Steps: guest A clicks "Join private room".
- Expected: the dialog says "You are a guest user, please sign up for joining private channels." Confirming goes to `/register`.

### 9. A signed-in user is told the room-name format for a room they can't join
*As a signed-in user, when I try a room I'm not allowed into, I want to be told which names are valid.*
- Steps: A signs in and joins the private room `lobby`. Then A joins `room-online`, which is reserved.
- Expected: each time, the dialog says "Please enter room name in the format room-1, room-2, room-3 etc. Other rooms are not accessible". No private tab remains. The connection stays `connected`, and joining a valid room name afterwards still works.

### 10. A signed-in user leaves a private room and joins it again
*As a signed-in user, when I leave a private room and join it right away, I want to be back in it with my messages reaching the others once.*
- Steps: A and B are in the same private room (B joins after A's presence has synced). A clicks "Leave room" and joins the same room again straight away. A sends a message, then B sends one.
- Expected: B shows "A left the room" and then "A joined the room". Both show "Members in chat: 2". Each message shows exactly once on both.
- Skipped for now: fails until ably-js waits for a pending detach before attaching (spec RTL4h): https://github.com/ably/ably-pubsub-js/issues/361

### 11. A user signs out and signs in as someone else in the same tab
*As a signed-in user, when I sign out and sign in as someone else in the same tab, I want the others to see the new person and not me.*
- Steps: Alice (A) and Bob (B) are in the same private room. A signs out from the user menu and is a connected guest on home. In the same page, A signs in as Carol and joins the same room.
- Expected: after the sign-out B shows "Alice left the room", "Members in chat: 1" and "Online: 1". After Carol joins, B shows "Carol joined the room", a member list with Bob and Carol and not Alice, "Members in chat: 2" and "Online: 2". Carol's own page shows one tab for the room and the same list, with no trace of Alice.

### 12. A signed-in user opens the same account in two tabs
*As a signed-in user with two tabs open, I want to count as one person in rooms and in Online.*
- Steps: A opens two tabs in the same browser context (same session cookies), and B is signed in in another browser. B joins a private room first, then both of A's tabs join it. Then A leaves the room in the first tab only.
- Expected: B lists A once, shows "Members in chat: 2" and "Online: 2". After A leaves in one tab, A's other tab sends a message and B receives it; B still lists A and shows "Members in chat: 2", because A's other tab is still in the room.

### 13. Each room tab keeps its own draft and messages
*As a guest in several rooms, I want each room tab to keep its own draft and messages.*
- Steps: guest A joins two public rooms and broadcasts in the first. In the second, A types a draft without sending it. A switches back to the first tab and types another draft, then switches back and forth.
- Expected: the active tab has `aria-selected=true` and the other room's pane is hidden. Each tab shows its own draft. The broadcast is only in the first room. Another guest then broadcasts into the second room while its pane is hidden: the message is in that pane only, and shows when A switches to it.

### 14. My message reaches all my tabs once
*As a signed-in user with two tabs open, I want a message I send in one tab to appear once in every tab, and once for the other people in the room.*
- Steps: A opens two tabs, and B is signed in in another browser. All three join the same private room and the same public room. With the private tab showing everywhere, A sends a message in the first tab. Then, with the public tab showing everywhere, A broadcasts in the first tab.
- Expected: the private message shows once in A's first tab (its own copy), once in A's second tab and once for B. The broadcast shows once on all three pages.

### 15. Others see that I am typing, and my own tabs do not
*As a signed-in user, I want others to see when I'm typing, without my own tabs telling me.*
- Steps: the same set-up as the previous journey, with the private tab showing everywhere. A types a few characters in the first tab without sending.
- Expected: B shows "A is typing..." and then it clears. A's first and second tab show nothing in the typing line.

### 16. A guest and a signed-in user chat together
*As a guest, I want to chat in public rooms with signed-in users, while the Online list stays theirs.*
- Steps: a guest and A (signed in) join the same public room. Each broadcasts a message.
- Expected: both messages show exactly once on both pages. The guest's chat is in public mode, and A's is in full mode. A shows "Online: 1", so the guest is not counted.

### 17. Everyone in a three-person room gets every message once
*As a member of a busy private room, I want everyone's messages to reach everyone once, and the member count to follow people coming and going.*
- Steps: A, B and C (Alice, Bob and Carol) join the same private room one after another, each after the previous count has shown. A sends a message, then C sends one. C leaves the room, then B leaves.
- Expected: all three show "Members in chat: 3". Each message shows exactly once on all three pages. A then shows "Carol left the room" with "Members in chat: 2", and "Bob left the room" with "Members in chat: 1".

### 18. A signed-in user sends a message to the others through the server
*As a signed-in user in a private room, I want to send a message through the server to the other people in the room, and see it once in my own tab.*
- Steps: the same set-up as journey 14, with the private tab showing everywhere. In A's first tab, A ticks "Send via server (to others)" and sends a message, then sends a second one the same way.
- Expected: the request to `/api/private-event` carries an `X-Socket-Id` header equal to the socket id that A's first tab shows, and `to_others` is true. A's first tab shows each message once as a gray "You" line marked "(sent to others via server)", and never as a bold broadcast line. B and A's second tab each show each message once as the bold broadcast line, without a name, because the broadcast carries only the text. The message box is cleared.

### 19. A message that cannot be sent through the server is not shown and the draft is kept
*As a signed-in user, I want a failed send to tell me, and to keep what I typed.*
- Steps: A joins a private room, ticks "Send via server (to others)", and the test makes `/api/private-event` answer with HTTP 500. A sends a message.
- Expected: the dialog "The message could not be sent, check the console for details." shows. A's room shows no line for the message, and the message box still holds the text. The test allows the two console errors this request logs.

### 20. Text typed while a message is sent through the server is kept
*As a signed-in user, I want what I type while a message is on its way to stay in the message box.*
- Steps: A joins a private room and ticks "Send via server (to others)". The test holds the request to `/api/private-event`, A sends a message, types the next one while the request is held, and then the test lets the request through.
- Expected: A's room shows the sent message once as the gray "You" line, and the message box still holds the text typed meanwhile.

### 21. A signed-in user invites someone on another page, who joins the room from the toast
*As a signed-in user in a private room, I want to invite someone who is online elsewhere in the app, and see them arrive.*
- Steps: Alice signs in. Bob signs in and has a second tab on another signed-in page (in the Blade app, a second chat page with no room open). Alice joins a private room and clicks Invite next to Bob in her Online list. Later she opens a second private room and invites Bob there too.
- Expected: Alice's button says "Invited" and a line says "Invited Bob to <room>". Each of Bob's tabs shows one toast, "Alice invited you to <room>", and Alice shows none. Join on Bob's other-page tab opens the room there and closes that toast; his first tab keeps its own. Alice's member list shows Bob, and his row says "in <room>" without an Invite button. After the second invite, Bob's first tab shows exactly two toasts and the other tab exactly one, so nothing arrived twice.

### 22. The Online list offers Invite only for others not in the room
*As a signed-in user, I want the list to offer Invite only where it makes sense.*
- Steps: Alice has two tabs, and Bob has two tabs. With no room open, Alice's list shows Bob and a hint, without an Invite button. Alice joins a private room. Bob joins the same room in one tab, and then leaves it. Alice's second tab joins the room as well. Alice then opens a public room.
- Expected: in the private room, Bob has one row (although he has two tabs) with one Invite button, and Alice is never listed, in either of her tabs. When Bob is in the room his row says "in <room>" without a button, and the button returns after he leaves. With the public room showing, the buttons are gone and the hint is back.

### 23. Do not disturb drops invites and does not queue them
*As someone who is busy, I want invites to stop showing, and not to pile up for later.*
- Steps: Alice joins two private rooms. Bob, with no rooms, ticks "Do not disturb". Alice invites him to the first room, and the test waits until Bob's page has logged the event. Bob unticks it, and Alice invites him to the second room.
- Expected: after the first invite Bob shows no toast. After the second he shows exactly one, for the second room, and none for the first.

### 24. An invite that cannot be sent is reported
*As a signed-in user, I want to be told when an invitation did not go out.*
- Steps: Alice joins a private room, and the test makes `/api/room-invite` answer with HTTP 500. Alice clicks Invite next to Bob. Then the test lets the request through and Alice clicks Invite again. The test allows the two console errors the failed request logs.
- Expected: the dialog "The invitation could not be sent, check the console for details." shows, the button is "Invite" again, no "Invited" line shows, and Bob shows no toast. After the second click Bob shows exactly one toast.

### 25. An invite reaches someone who has moved between pages
*As someone who uses several pages of the app, I want invites to reach me wherever I am, once.*
- Steps: Bob loads the first signed-in page and moves on to the others through their links (in the starter-kit apps: Welcome, the dashboard, then Settings). Alice joins a private room and invites him. Bob clicks Join. Then Bob signs out.
- Expected: Bob's page asked to authorize his user channel only once during the whole walk, and shows the invite as exactly one toast. Join opens the room. After he signs out, his row is gone from Alice's list, so she cannot invite him, and his page shows no invite state and no toast.

### 26. A guest sees no Online list and opens no user channel
*As a guest, I am never offered invitations.*
- Steps: a guest joins a public room. Alice signs in.
- Expected: the guest's page asked to authorize no user channel, and has no Online list, Do not disturb or invite state. Alice's page asked only for her own user channel, and shows the Online list.

### 27. A signed-in user goes from Welcome to the dashboard, back to Welcome, and to the dashboard again, and still sees who is online
*As a signed-in user who moves between the Welcome page and the dashboard, I want the Online count and list to be right every time I arrive on the dashboard, with no errors.*
- Steps: Alice signs in. Bob signs in, loads Welcome, and clicks its Dashboard link. He goes back to Welcome with the browser's back button, and clicks the Dashboard link again. Only the starter-kit apps run this journey: the Blade app has a single signed-in page.
- Expected: each time Bob arrives on the dashboard, "Online: 2" shows and the list has Alice's row, and the page logs no console error.
- Skipped for now: fails until ably-js waits for a pending detach before attaching (spec RTL4h): https://github.com/ably/ably-pubsub-js/issues/361. The count and the list are right; the journey only fails because ably-js logs a detach error (90001, an attach while the channel is still detaching) when the layout's Online channel is left and attached again.

### 28. A guest on the Welcome page signs in with its Log in link and stays connected as the user without a reload
*As a guest on the Welcome page, I want to sign in with its Log in link and stay connected in real time, without the page reloading.*
- Steps: Bob signs in and stays on the dashboard. Alice opens Welcome as a guest and waits until it is connected. She clicks the page's Log in link (a visit inside the page, not a page load), fills in the form and submits it, and lands on the dashboard. Only the starter-kit apps run this journey: in the Blade app the Log in link is a page load.
- Expected: Alice's page is still the page she loaded, and its connection status is `connected` again within 10 seconds, after Echo switched the open connection from the guest to her. Bob's Online count shows 2 and his list has one row for Alice, with no guest entry. The page logs no console error and no uncaught page error: ably-js's 40102 lines for the switch are warnings, and the 40102 does not reach the app's `error()` callbacks.

## Server-side rendering checks

`specs/ssr.spec.ts` runs for the React, Vue and Svelte apps only. It has four tests: the first two fetch pages without JavaScript and check the HTML that the server rendered into the page's root element, and the other two load pages in the browser and check that they hydrate cleanly.

- A guest gets server-rendered pages, and a failing server render is not hidden: the SSR server's health check answers, the app's `ssr` config has `throw_on_error` on, Inertia's gateway renders the page of `/` but throws for a page the renderer cannot render (a component that does not exist) instead of returning nothing for the browser to render, and `/`, `/login` and `/register` come back with their content rendered on the server.
- A signed-in user gets server-rendered pages: `/`, the dashboard and `/settings/profile`.
- On every page those two fetch, the connection status and the Online count are not in the server's HTML, because they render only after mount (Inertia's [`WhenMounted`](https://inertiajs.com/docs/v3/advanced/server-side-rendering#client-only-components)).
- A guest loads Welcome, and a signed-in user loads Welcome and then the dashboard, without a hydration mismatch: the page reports no hydration warning or error, and the connection status reaches `connected`.
- Known limit: in the Svelte app, `/settings/profile` logs one `hydration_mismatch` warning. The starter kit's own `DeleteUser` puts a `Button` inside a `DialogTrigger` (a button inside a button), which the browser re-nests, so the hydration checks leave that page out. The kit is left unchanged.
