// The "Online" count and list for a signed-in user. This is the only module that subscribes to the room-online
// presence channel: Echo's here() only fires on presence events, so a second subscriber would get nothing until the next one.
//
// Next to each person who is not in the active private room the list shows an Invite button. The server cannot see
// presence, so "not in the room" is decided here, from the active room's member ids (rooms.js).

import { postInvite } from './api.js';
import { INVITE_TOAST_MS, ONLINE_ROOM, TEXT, invitedText } from './contract.js';
import * as dialog from './dialog.js';
import * as render from './render.js';
import * as rooms from './rooms.js';

// Everyone online, by id; null until the first presence event
let online = null;
// "room|id" of invites that went out, with the timer that ends their "Invited" label; and the ones being sent
const invited = new Map();
const sending = new Set();
// The latest invite that went out: its status line shows while that invite is still open in the active room
let lastInvite = null;
let user;
let inviteUrl;

export function init(root, currentUser) {
    user = currentUser;
    inviteUrl = root.dataset.inviteUrl;
    rooms.onChange(refresh);

    window.Echo.join(ONLINE_ROOM)
        .here((members, err) => {
            if (err) {
                return console.error(err);
            }
            online = new Map();
            members.forEach((member) => online.set(member?.id, member));
            refresh();
        })
        .joining((member) => {
            online ??= new Map();
            online.set(member?.id, member);
            refresh();
        })
        .leaving((member) => {
            online?.delete(member?.id);
            refresh();
        })
        .error((err) => console.error(err));
}

function refresh() {
    if (!online) {
        return;
    }
    render.onlineCount(online.size);

    const room = rooms.activePrivate();
    const others = [...online.values()].filter((member) => Number(member?.id) !== user.id);
    others.sort((a, b) => a.name.localeCompare(b.name));

    const rows = others.map((member) => {
        const id = Number(member.id);
        const key = `${room?.name}|${id}`;
        let state = 'none'; // no private room is active, or its members have not arrived yet
        if (room?.memberIds?.has(id)) {
            // The invited person arrived: the invite has done its job
            forget(key);
            state = 'in-room';
        } else if (room?.memberIds) {
            state = sending.has(key) ? 'sending' : invited.has(key) ? 'invited' : 'invite';
        }

        return { id, name: member.name, room: room?.name, state };
    });

    const status = lastInvite && lastInvite.room === room?.name && invited.has(lastInvite.key);
    render.inviteStatus(status ? invitedText(lastInvite.name, lastInvite.room) : '');
    render.onlineList(rows, !others.length ? TEXT.nobodyOnline : room ? '' : TEXT.inviteHint, invite);
}

function forget(key) {
    clearTimeout(invited.get(key));
    invited.delete(key);
}

async function invite({ id, name, room }) {
    const key = `${room}|${id}`;
    sending.add(key);
    refresh();

    let sent = false;
    try {
        await postInvite(inviteUrl, id, room);
        sent = true;
    } catch (err) {
        console.error(err);
        // The line about an earlier invite would be stale now
        lastInvite = null;
        dialog.alert(TEXT.inviteError);
    }
    sending.delete(key);
    if (sent) {
        // The button says "Invited" for as long as the toast lasts, then offers the invite again
        invited.set(key, setTimeout(() => {
            invited.delete(key);
            refresh();
        }, INVITE_TOAST_MS));
        lastInvite = { key, name, room };
    }
    refresh();
}
