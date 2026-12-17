// Names, texts, timings and state helpers for the chat components. Nothing in this file uses Echo.
// The other apps in this repository use the same values.

export const PUBLIC_EVENT = 'PublicMessageEvent';
export const PRIVATE_EVENT = 'PrivateMessageEvent';

// Client events (whispers) on a private room's channel
export const WHISPER_MESSAGE = 'message';
export const WHISPER_TYPING = 'typing';

// A typing name disappears this long after its last typing whisper
export const TYPING_EXPIRY_MS = 1500;
// A client sends at most one typing whisper per this interval
export const TYPING_THROTTLE_MS = 1000;

// The presence channel every signed-in user joins in the app layout, for the "Online" count.
// It can't be opened as a chat room: leaving that room would also leave this channel.
export const ONLINE_ROOM = 'room-online';
export const RESERVED_ROOMS = [ONLINE_ROOM];

// The type of the notification Laravel broadcasts to a user's private channel (App.Models.User.{id}) for an invite
export const INVITE_TYPE = 'App.Notifications.RoomInvite';
// An invite toast goes away by itself after this long; the "Invited" label on the sender's button lasts as long
export const INVITE_TOAST_MS = 30_000;

export const TEXT = {
    publicPrompt: 'Enter the public room name (e.g. notification)',
    privatePrompt: 'Enter the private room name (e.g. room-1, room-2)',
    guest: 'You are a guest user, please sign up for joining private channels.',
    guestConfirm: 'Yes, I want to register',
    guestCancel: 'Stay on the homepage',
    public401: "You don't have the access to join this public room.",
    publicError:
        'An error occurred while trying to join a public room, check the console for details.',
    private403:
        'Please enter room name in the format room-1, room-2, room-3 etc. Other rooms are not accessible',
    privateError:
        'An error occurred while trying to join a private room, check the console for details.',
    sendError: 'The message could not be sent, check the console for details.',
    inviteError:
        'The invitation could not be sent, check the console for details.',
    inviteHint: 'Open a private room to invite someone.',
    nobodyOnline: 'No one else is online.',
};

export const inviteText = (from: string, room: string) =>
    `${from} invited you to ${room}`;
export const invitedText = (name: string, room: string) =>
    `Invited ${name} to ${room}`;

export type RoomType = 'public' | 'private';

/** An open room (one tab). The id is new for every join, so leaving and rejoining a room mounts it afresh. */
export type RoomRef = {
    id: number;
    name: string;
    type: RoomType;
};

export type MessageKind = 'status' | 'user' | 'sent' | 'broadcast';

export type ChatMessage = {
    id: number;
    kind: MessageKind;
    time: string;
    text: string;
    user?: string;
};

export type Member = {
    id: number | string;
    name?: string;
};

export type Whisper = {
    user?: string;
    id?: number;
    message?: unknown;
};

/**
 * A presence channel's members, keyed by id. A plain object, not a Map: Svelte's $state makes plain
 * objects and arrays reactive, but not Maps.
 */
export type Members = Record<string, Member>;

/** The state of one room's pane: its lines, who is typing and (private rooms) its members. */
export type RoomState = {
    messages: ChatMessage[];
    typingNames: string[];
    members: Members | null;
};

export function newRoomState(): RoomState {
    return { messages: [], typingNames: [], members: null };
}

let nextMessageId = 1;

/** Message text as a string: strings as they are, anything else (numbers, objects) as JSON. */
function toText(value: unknown): string {
    if (typeof value === 'string') {
        return value;
    }

    return value === undefined || value === null ? '' : JSON.stringify(value);
}

function addMessage(
    state: RoomState,
    kind: MessageKind,
    text: unknown,
    user?: string,
): void {
    state.messages.push({
        id: nextMessageId++,
        kind,
        time: new Date().toLocaleTimeString(),
        text: toText(text),
        user,
    });
}

/** An italic status line. */
export function addStatus(state: RoomState, text: string): void {
    addMessage(state, 'status', text);
}

/** A "<b>user</b>: text" line (a client message). */
export function addUser(state: RoomState, user: unknown, text: unknown): void {
    addMessage(state, 'user', text, toText(user));
}

/** A gray "You" line: a message this tab sent through the server, which Laravel does not broadcast back to it. */
export function addSent(state: RoomState, text: unknown): void {
    addMessage(state, 'sent', text);
}

/** A bold line (a message broadcast through Laravel). */
export function addBroadcast(state: RoomState, text: unknown): void {
    addMessage(state, 'broadcast', text);
}

/**
 * The member set of a presence channel, keyed by id: here() replaces it, joining() adds to it, leaving()
 * removes from it. The count is the number of members in it.
 */
export function membersOf(list: Member[]): Members {
    const members: Members = {};
    list.forEach((member) => {
        members[memberKey(member)] = member;
    });

    return members;
}

export function addMember(members: Members, member: Member): void {
    members[memberKey(member)] = member;
}

export function removeMember(members: Members, member: Member): void {
    delete members[memberKey(member)];
}

export function memberCount(members: Members): number {
    return Object.keys(members).length;
}

function memberKey(member: Member): string {
    return String(member?.id ?? member);
}

export function memberName(member: Member): string {
    return member?.name ?? `User ${String(member?.id ?? member)}`;
}

export function setMembers(state: RoomState, list: Member[]): void {
    state.members = membersOf(list);
    const count = memberCount(state.members);
    addStatus(
        state,
        count <= 1
            ? 'There are no other users in this room'
            : `There are ${count} users in this room`,
    );
}

export function memberJoined(state: RoomState, member: Member): void {
    state.members ??= {};
    addMember(state.members, member);
    addStatus(state, `${memberName(member)} joined the room`);
}

export function memberLeft(state: RoomState, member: Member): void {
    if (state.members) {
        removeMember(state.members, member);
    }
    addStatus(state, `${memberName(member)} left the room`);
}

/**
 * The HTTP status in a channel error. Echo's error() listeners can receive an Ably ErrorInfo (statusCode),
 * a channel state change (reason.statusCode) or a plain number.
 */
export function errorStatus(err: unknown): number | undefined {
    if (typeof err === 'number') {
        return err;
    }

    const value = err as
        | { statusCode?: number; reason?: { statusCode?: number } }
        | null
        | undefined;

    return value?.statusCode ?? value?.reason?.statusCode;
}

/** Debug log for every event on a channel (listenToAll). */
export function logEvent(eventName: string, data: unknown): void {
    console.log(`Event :: ${eventName}, data is :: ${JSON.stringify(data)}`);
}

export function findRoom(
    rooms: RoomRef[],
    type: RoomType,
    name: string,
): RoomRef | undefined {
    return rooms.find((room) => room.type === type && room.name === name);
}

/** Remove a room and return the id of the tab to activate next: the previous one, or the first. */
export function removeRoom(
    rooms: RoomRef[],
    id: number,
    activeId: number | null,
): { rooms: RoomRef[]; activeId: number | null } {
    const index = rooms.findIndex((room) => room.id === id);
    if (index === -1) {
        return { rooms, activeId };
    }

    const rest = rooms.filter((room) => room.id !== id);
    if (activeId !== id) {
        return { rooms: rest, activeId };
    }

    const next = rest[index - 1] ?? rest[0];

    return { rooms: rest, activeId: next?.id ?? null };
}

/**
 * The names currently typing in one room. Each name expires TYPING_EXPIRY_MS after its last typing whisper.
 */
export class TypingTracker {
    private timers = new Map<string, ReturnType<typeof setTimeout>>();

    constructor(private onChange: (names: string[]) => void) {}

    seen(name: string): void {
        clearTimeout(this.timers.get(name));
        this.timers.set(
            name,
            setTimeout(() => {
                this.timers.delete(name);
                this.onChange(this.names());
            }, TYPING_EXPIRY_MS),
        );
        this.onChange(this.names());
    }

    names(): string[] {
        return [...this.timers.keys()];
    }

    dispose(): void {
        this.timers.forEach((timer) => clearTimeout(timer));
        this.timers.clear();
    }
}

/** "A is typing...", "A, B are typing..." or an empty string. */
export function typingText(names: string[]): string {
    if (names.length === 0) {
        return '';
    }

    return `${names.join(', ')} ${names.length === 1 ? 'is' : 'are'} typing...`;
}

/** Returns a function that calls send() at most once per TYPING_THROTTLE_MS. */
export function throttle(send: () => void): () => void {
    let last = 0;

    return () => {
        const now = Date.now();
        if (now - last >= TYPING_THROTTLE_MS) {
            last = now;
            send();
        }
    };
}
