// The open rooms (one tab each) and their Echo channels. This is the only module that subscribes to chat rooms.
//
// A public room is one Echo public channel. A private room is two: a private channel for events and client
// events (whispers), and a presence channel of the same name for the member list.

import { postPublicMessage } from './api.js';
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
let user;

export function init(root, currentUser) {
    tabs = root.querySelector('[data-tabs]');
    panes = root.querySelector('[data-panes]');
    publicEventUrl = root.dataset.publicEventUrl;
    user = currentUser;
}

function find(type, name) {
    return rooms.find((room) => room.type === type && room.name === name);
}

function add(type, name) {
    const room = { type, name, open: true, ...render.pane(type, name, user) };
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
            sendWhisper(room);
        } else if (event.key.length === 1) {
            sendTyping();
        }
    });
    room.sendButton.addEventListener('click', () => sendWhisper(room));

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
    const showMembers = () => render.members(room, [...members.values()]);
    const memberName = (member) => member?.name ?? `User ${member}`;

    window.Echo.join(name)
        .here((list, err) => {
            if (err) {
                return console.error(err);
            }
            members.clear();
            list.forEach((member) => members.set(member?.id, member));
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
}
