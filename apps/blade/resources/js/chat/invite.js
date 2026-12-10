// Invites sent to this user: Laravel's RoomInvite notification arrives on the user's private channel
// (App.Models.User.{id}) and shows as a toast with Join and Dismiss. "Do not disturb" stops listening, so invites
// that arrive meanwhile are dropped, not kept for later.

import { INVITE_TOAST_MS, INVITE_TYPE, inviteText, logEvent } from './contract.js';
import * as render from './render.js';

let channel;
let listening = false;
let subscribed = false;
let dnd = false;
let join;

export function init(user, joinRoom) {
    join = joinRoom;
    const switchElement = document.querySelector('[data-testid=dnd]');

    channel = window.Echo.private(`App.Models.User.${user.id}`)
        .subscribed(() => {
            subscribed = true;
            showState();
        })
        .listenToAll(logEvent)
        .error((err) => console.error(err));
    // The browser may restore the switch as it was on a reload
    dnd = switchElement.checked;
    if (!dnd) {
        listen();
    }

    switchElement.addEventListener('change', () => {
        dnd = switchElement.checked;
        if (dnd) {
            stopListening();
        } else {
            listen();
        }
        showState();
    });
}

// Echo does not guard against registering the same listener twice, so keep track of it here
function listen() {
    if (!listening) {
        channel.notification(onInvite);
        listening = true;
    }
}

function stopListening() {
    if (listening) {
        channel.stopListeningForNotification(onInvite);
        listening = false;
    }
}

function showState() {
    render.inviteState(!subscribed ? 'connecting' : dnd ? 'dnd' : 'listening');
}

function onInvite(notification) {
    if (notification.type !== INVITE_TYPE) {
        return;
    }
    const { from, room } = notification;
    const remove = () => {
        clearTimeout(timer);
        element.remove();
    };
    const element = render.toast(inviteText(from, room), from, room, {
        onJoin: () => {
            remove();
            join(room);
        },
        onDismiss: remove,
    });
    const timer = setTimeout(remove, INVITE_TOAST_MS);
}
