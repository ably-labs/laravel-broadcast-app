// The invite state that the Do not disturb switch, the invite listener, the Online list and the chat share.
import { INVITE_TOAST_MS } from '@/lib/chat';
import { createStore } from '@/lib/store';

type InviteState = {
    /** Do not disturb: invites are dropped, not kept for later. */
    dnd: boolean;
    /** The user channel is attached, so invites can reach this user. */
    subscribed: boolean;
    /** A room to open once the chat is on screen (a toast's Join from another page). */
    pendingJoin: string | null;
    /** "room|id" of invites that went out and were not answered yet. */
    invited: string[];
    /** The latest invite sent, for the status line under the list. */
    lastInvite: { key: string; name: string; room: string } | null;
};

const initial: InviteState = {
    dnd: false,
    subscribed: false,
    pendingJoin: null,
    invited: [],
    lastInvite: null,
};
const store = createStore<InviteState>(initial);
const timers = new Map<string, ReturnType<typeof setTimeout>>();

export const useInvite = store.use;
export const inviteKey = (room: string, id: number) => `${room}|${id}`;

export const setDnd = (dnd: boolean) =>
    store.set((state) => ({ ...state, dnd }));
export const setSubscribed = (subscribed: boolean) =>
    store.set((state) => ({ ...state, subscribed }));
export const requestJoin = (room: string) =>
    store.set((state) => ({ ...state, pendingJoin: room }));

export function takeJoin(): string | null {
    const { pendingJoin } = store.get();
    if (pendingJoin) {
        store.set((state) => ({ ...state, pendingJoin: null }));
    }

    return pendingJoin;
}

/** The invite went out: "Invited" shows for as long as the toast lasts, then the invite can be sent again. */
export function markInvited(key: string, name: string, room: string) {
    clearTimeout(timers.get(key));
    timers.set(
        key,
        setTimeout(() => forget(key), INVITE_TOAST_MS),
    );
    store.set((state) => ({
        ...state,
        invited: [...state.invited.filter((k) => k !== key), key],
        lastInvite: { key, name, room },
    }));
}

/** The invite is over: the invitee joined the room, or its time is up. */
export function forget(key: string) {
    clearTimeout(timers.get(key));
    timers.delete(key);
    store.set((state) =>
        state.invited.includes(key)
            ? { ...state, invited: state.invited.filter((k) => k !== key) }
            : state,
    );
}

/** A later invite failed: the line about the one before it would be stale. */
export const clearLastInvite = () =>
    store.set((state) => ({ ...state, lastInvite: null }));

/** Back to the start, for when another user signs in. */
export function resetInvites() {
    timers.forEach((timer) => clearTimeout(timer));
    timers.clear();
    store.set(() => initial);
}
