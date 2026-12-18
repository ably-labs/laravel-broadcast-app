// Names, timings, texts and helpers shared by the chat components (no Echo code here).
// The other apps in this repository use the same values.

export type RoomType = 'public' | 'private';

/** An open room (one tab). `id` is unique per join, so leaving and joining a room again mounts it afresh. */
export type RoomRef = { id: number; name: string; type: RoomType };

export type MessageKind = 'status' | 'user' | 'sent' | 'broadcast';

export type ChatMessage = {
    id: number;
    kind: MessageKind;
    time: string;
    text: string;
    user?: string;
};

/** A presence member: the id and name that routes/channels.php returns for the signed-in user. */
export type Member = { id: number | string; name?: string };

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

let lastMessageId = 0;

/** A new message line, stamped with the current time. Call it from event handlers and effects, not while rendering. */
export function chatMessage(
    kind: MessageKind,
    text: unknown,
    user?: string,
): ChatMessage {
    lastMessageId += 1;

    return {
        id: lastMessageId,
        kind,
        time: new Date().toLocaleTimeString(),
        text: String(text),
        user,
    };
}

/**
 * The HTTP status in a channel error. Echo's error() listeners can receive an Ably ErrorInfo (statusCode),
 * a channel state change (reason.statusCode) or a plain number.
 */
export function errorStatus(err: unknown): number | undefined {
    if (typeof err === 'number') {
        return err;
    }

    const error = err as
        | { statusCode?: number; reason?: { statusCode?: number } }
        | null
        | undefined;

    return error?.statusCode ?? error?.reason?.statusCode;
}

/** Debug log for every event on a channel (listenToAll). */
export function logEvent(eventName: string, data: unknown): void {
    console.log(
        'Event :: ' + eventName + ', data is :: ' + JSON.stringify(data),
    );
}

/** The display name of a presence member. */
export function memberName(member: Member): string {
    return member?.name ?? `User ${String(member?.id ?? member)}`;
}

/** The member set: here() replaces it, joining() adds to it, leaving() removes from it. Keyed by id. */
export type MemberAction =
    | { type: 'here'; members: Member[] }
    | { type: 'joining' | 'leaving'; member: Member };

export function membersReducer(
    members: Map<Member['id'], Member> | null,
    action: MemberAction,
): Map<Member['id'], Member> {
    if (action.type === 'here') {
        return new Map(action.members.map((member) => [member?.id, member]));
    }

    const next = new Map(members ?? []);
    if (action.type === 'joining') {
        next.set(action.member?.id, action.member);
    } else {
        next.delete(action.member?.id);
    }

    return next;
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
