// Names, timings and texts shared by the chat modules. The other apps in this repository use the same values.

export const PUBLIC_EVENT = 'PublicMessageEvent';
export const PRIVATE_EVENT = 'PrivateMessageEvent';

// Client events (whispers) on a private room's channel
export const WHISPER_MESSAGE = 'message';
export const WHISPER_TYPING = 'typing';

// A typing name disappears this long after its last typing whisper
export const TYPING_EXPIRY_MS = 1500;
// A client sends at most one typing whisper per this interval
export const TYPING_THROTTLE_MS = 1000;

// The presence channel every signed-in user joins on this page, for the "Online" count.
// It can't be opened as a chat room: leaving that room would also leave this channel.
export const ONLINE_ROOM = 'room-online';

// The type of the notification Laravel broadcasts to a user's private channel (App.Models.User.{id}) for an invite
export const INVITE_TYPE = 'App\\Notifications\\RoomInvite';
// An invite toast goes away by itself after this long; the "Invited" label on the sender's button lasts as long
export const INVITE_TOAST_MS = 30_000;

export const TEXT = {
    publicPrompt: 'Enter the public room name (e.g. notification)',
    privatePrompt: 'Enter the private room name (e.g. room-1, room-2)',
    guest: 'You are a guest user, please sign up for joining private channels.',
    guestConfirm: 'Yes, I want to register',
    guestCancel: 'Stay on the homepage',
    public401: "You don't have the access to join this public room.",
    publicError: 'An error occurred while trying to join a public room, check the console for details.',
    private403: 'Please enter room name in the format room-1, room-2, room-3 etc. Other rooms are not accessible',
    privateError: 'An error occurred while trying to join a private room, check the console for details.',
    waitingForConnection: 'Waiting for the connection...',
    sendError: 'The message could not be sent, check the console for details.',
    inviteError: 'The invitation could not be sent, check the console for details.',
    inviteHint: 'Open a private room to invite someone.',
    nobodyOnline: 'No one else is online.',
};

export const inviteText = (from, room) => `${from} invited you to ${room}`;
export const invitedText = (name, room) => `Invited ${name} to ${room}`;

/**
 * The HTTP status in a channel error. Echo's error() listeners can receive an Ably ErrorInfo (statusCode),
 * a channel state change (reason.statusCode) or a plain number.
 */
export function errorStatus(err) {
    return err?.statusCode ?? err?.reason?.statusCode ?? (typeof err === 'number' ? err : undefined);
}

/** Debug log for every event on a channel (listenToAll). */
export function logEvent(eventName, data) {
    console.log('Event :: ' + eventName + ', data is :: ' + JSON.stringify(data));
}
