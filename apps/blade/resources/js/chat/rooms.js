// The open rooms (one tab each) and their Echo channels. This is the only module that subscribes to chat rooms.
//
// A public room is one Echo public channel. A private room is two: a private channel for events and client
// events (whispers), and a presence channel of the same name for the member list.

import { postPrivateMessage, postPublicMessage } from './api.js';
import {
    PRIVATE_EVENT,
    PUBLIC_EVENT,
    TEXT,
    WHISPER_MESSAGE,
    WHISPER_TYPING,
    errorStatus,
    logEvent,
} from './contract.js';
import * as dialog from './dialog.js';
import * as render from './render.js';
import { TypingTracker, throttle, typingText } from './typing.js';

const rooms = [];
let active = null;
let tabs;
let panes;
let publicEventUrl;
let privateEventUrl;
let user;
// Called whenever the active room or its member set changes (the Online list follows it)
let changed = () => {};

export function onChange(callback) {
    changed = callback;
}

/** The active room if it is private: its name and member ids (null until its presence has synced); otherwise null. */
export function activePrivate() {
    if (active?.type !== 'private') {
        return null;
    }

    return { name: active.name, memberIds: active.members && new Set([...active.members.keys()].map(Number)) };
}

export function init(root, currentUser) {
    tabs = root.querySelector('[data-tabs]');
    panes = root.querySelector('[data-panes]');
    publicEventUrl = root.dataset.publicEventUrl;
    privateEventUrl = root.dataset.privateEventUrl;
    user = currentUser;
}

function find(type, name) {
    return rooms.find((room) => room.type === type && room.name === name);
}

function add(type, name) {
    const room = { type, name, open: true, members: null, ...render.pane(type, name, user) };
    room.tab = render.tab(type, name);
    room.tab.addEventListener('click', () => activate(room));
    room.leaveButton.addEventListener('click', () => leave(room));
    tabs.append(room.tab);
    panes.append(room.pane);
    rooms.push(room);
    activate(room);

    return room;
}

function activate(room) {
    active = room;
    for (const other of rooms) {
        other.tab.setAttribute('aria-selected', String(other === room));
        other.pane.hidden = other !== room;
    }
    render.scrollToBottom(room.list);
    room.input.focus();
    changed();
}

function append(room, line) {
    if (room.open) {
        room.list.append(line);
        render.scrollToBottom(room.list);
    }
}

function status(room, text) {
    append(room, render.message('status', text));
}

/** Join a public room, or switch to its tab if it is already open. */
export function joinPublic(name) {
    const open = find('public', name);
    if (open) {
        return activate(open);
    }

    const room = add('public', name);
    room.input.addEventListener('keydown', (event) => {
        if (event.key === 'Enter') {
            sendPublic(room);
        }
    });
    room.sendButton.addEventListener('click', () => sendPublic(room));

    window.Echo.channel(name)
        .subscribed(() => status(room, `Subscribed to public room ${name}`))
        .listenToAll(logEvent)
        .listen(PUBLIC_EVENT, (data) => append(room, render.message('broadcast', data?.message)))
        .error((err) => {
            console.error(err);
            if (room.open) {
                leave(room);
                dialog.alert(errorStatus(err) === 401 ? TEXT.public401 : TEXT.publicError);
            }
        });
}

/** Broadcast through Laravel; every subscriber, the sender included, gets the PublicMessageEvent. */
function sendPublic(room) {
    const text = room.input.value.trim();
    if (!text) {
        return;
    }
    room.input.value = '';

    postPublicMessage(publicEventUrl, room.name, text).catch((err) => {
        console.error(err);
        dialog.alert(TEXT.sendError);
    });
}

/** Join a private room (its private and presence channels), or switch to its tab if it is already open. */
export function joinPrivate(name) {
    const open = find('private', name);
    if (open) {
        return activate(open);
    }

    const room = add('private', name);
    room.typingTracker = new TypingTracker((names) => {
        room.typing.textContent = typingText(names);
    });
    const sendTyping = throttle(() => room.channel.whisper(WHISPER_TYPING, { user: user.name, id: user.id }));
    room.input.addEventListener('keydown', (event) => {
        if (event.key === 'Enter') {
            sendPrivate(room);
        } else if (event.key.length === 1) {
            sendTyping();
        }
    });
    room.sendButton.addEventListener('click', () => sendPrivate(room));
    room.viaServer.addEventListener('change', () => updateSendState(room));

    room.channel = window.Echo.private(name)
        .subscribed(() => status(room, `Subscribed to private room ${name}`))
        .listenToAll(logEvent)
        .listen(PRIVATE_EVENT, (data) => append(room, render.message('broadcast', data?.message)))
        .listenForWhisper(WHISPER_MESSAGE, (data) => append(room, render.message('user', data?.message, data?.user)))
        .listenForWhisper(WHISPER_TYPING, (data) => {
            if (data?.user && data.id !== user.id) {
                room.typingTracker.seen(data.user);
            }
        })
        .error((err) => {
            console.error(err);
            if (room.open) {
                leave(room);
                dialog.alert(errorStatus(err) === 403 ? TEXT.private403 : TEXT.privateError);
            }
        });

    // The member set: here() replaces it, joining() adds to it, leaving() removes from it
    const members = new Map();
    const showMembers = () => {
        render.members(room, [...members.values()]);
        changed();
    };
    const memberName = (member) => member?.name ?? `User ${member}`;

    window.Echo.join(name)
        .here((list, err) => {
            if (err) {
                return console.error(err);
            }
            members.clear();
            list.forEach((member) => members.set(member?.id, member));
            room.members = members;
            showMembers();
            status(room, members.size <= 1 ? 'There are no other users in this room' : `There are ${members.size} users in this room`);
        })
        .joining((member) => {
            members.set(member?.id, member);
            showMembers();
            status(room, `${memberName(member)} joined the room`);
        })
        .leaving((member) => {
            members.delete(member?.id);
            showMembers();
            status(room, `${memberName(member)} left the room`);
        })
        .listenToAll(logEvent)
        .error((err) => console.error(err));
}

/** With "Send via server" on, send through Laravel; otherwise send a client event. */
function sendPrivate(room) {
    if (room.viaServer.checked) {
        sendViaServer(room);
    } else {
        sendWhisper(room);
    }
}

/**
 * Send to the other members through Laravel (toOthers). The sender is left out of the broadcast, so it shows its own
 * line when the request succeeds, and keeps the draft when it fails.
 */
async function sendViaServer(room) {
    const text = room.input.value.trim();
    const socketId = window.Echo.socketId();
    if (!text || !socketId) {
        return;
    }

    try {
        await postPrivateMessage(privateEventUrl, room.name, text, socketId);
    } catch (err) {
        console.error(err);
        dialog.alert(TEXT.sendError);

        return;
    }
    // Keep what the user typed meanwhile: clear the draft only if it is still the text that was sent
    if (room.input.value.trim() === text) {
        room.input.value = '';
    }
    append(room, render.message('sent', text));
}

/** Without a socket id Laravel cannot leave the sender out, so Send waits for the connection while "via server" is on. */
function updateSendState(room) {
    const waiting = room.viaServer.checked && !window.Echo.socketId();
    room.sendButton.disabled = waiting;
    room.viaServerHint.textContent = waiting ? TEXT.waitingForConnection : '';
}

/** Re-check every private room's Send button; called when the connection changes. */
export function updateSendStates() {
    for (const room of rooms) {
        if (room.type === 'private') {
            updateSendState(room);
        }
    }
}

/** Send a client event to the other members; the sender shows its own line unless Echo echoes it back. */
function sendWhisper(room) {
    const text = room.input.value.trim();
    if (!text || !user?.name) {
        return;
    }
    room.input.value = '';

    room.channel.whisper(WHISPER_MESSAGE, { user: user.name, message: text }, (err) => {
        if (err) {
            console.error(err);
            dialog.alert(TEXT.sendError);
        } else if (!window.Echo.options.echoMessages) {
            append(room, render.message('user', text, user.name));
        }
    });
}

/** Leave only this tab's channels, remove the tab and activate the previous one (or the first). */
function leave(room) {
    room.open = false;
    if (room.type === 'public') {
        window.Echo.leaveChannel(room.name, 'public');
    } else {
        window.Echo.leaveChannel(room.name, 'private');
        window.Echo.leaveChannel(room.name, 'presence');
        room.typingTracker.dispose();
    }

    const index = rooms.indexOf(room);
    rooms.splice(index, 1);
    room.tab.remove();
    room.pane.remove();

    if (active === room) {
        active = null;
        const next = rooms[index - 1] ?? rooms[0];
        if (next) {
            activate(next);
        }
    }
    changed();
}
