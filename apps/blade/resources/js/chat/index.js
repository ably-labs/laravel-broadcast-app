// The chat page (/). Guests get public rooms; signed-in users also get private rooms, the "Online" list and invites.
// Logging in and out are full page loads, so the page never has to switch users or clean up on logout.

import { ONLINE_ROOM, TEXT } from './contract.js';
import * as dialog from './dialog.js';
import * as invite from './invite.js';
import * as online from './online.js';
import * as render from './render.js';
import * as rooms from './rooms.js';

closeUserMenuOnOutsideClick();

const root = document.getElementById('chat');
if (root && window.Echo) {
    boot(root, window.Echo);
}

function boot(root, echo) {
    const user = root.dataset.userId ? { id: Number(root.dataset.userId), name: root.dataset.userName } : null;

    // Connection status and socket id
    const showConnection = () => {
        render.connection(echo.connectionStatus(), echo.socketId());
        rooms.updateSendStates();
    };
    showConnection();
    echo.onConnectionChange(showConnection);

    // Log the raw Ably connection's state changes, including token expiry (40142)
    echo.connector.ably?.connection.on((stateChange) => {
        console.log('LOGGER:: Connection event :: ', stateChange);
        if (stateChange.current === 'disconnected' && stateChange.reason?.code === 40142) {
            console.log('LOGGER:: Connection token expired https://help.ably.io/error/40142');
        }
    });

    rooms.init(root, user);

    if (user) {
        online.init(root, user);
        invite.init(user, rooms.joinPrivate);
    }

    root.querySelector('[data-testid=join-public]').addEventListener('click', async () => {
        const name = await dialog.prompt(TEXT.publicPrompt);
        if (name) {
            rooms.joinPublic(name);
        }
    });

    root.querySelector('[data-testid=join-private]').addEventListener('click', async () => {
        if (!user) {
            if (await dialog.confirm(TEXT.guest, TEXT.guestConfirm, TEXT.guestCancel)) {
                window.location.assign(root.dataset.registerUrl);
            }

            return;
        }

        const name = await dialog.prompt(TEXT.privatePrompt);
        if (!name) {
            return;
        }
        if (name === ONLINE_ROOM) {
            return dialog.alert(TEXT.private403);
        }
        rooms.joinPrivate(name);
    });
}

/** The navbar's user menu is a <details> element; close it when the user clicks elsewhere. */
function closeUserMenuOnOutsideClick() {
    document.addEventListener('click', (event) => {
        const menu = document.querySelector('[data-testid=user-menu][open]');
        if (menu && !menu.contains(event.target)) {
            menu.removeAttribute('open');
        }
    });
}
