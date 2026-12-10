// The invite state that the Do not disturb switch, the invite listener, the Online list and the chat share.
import { reactive } from 'vue';
import { INVITE_TOAST_MS } from '@/lib/chat';

const initial = () => ({
    /** Do not disturb: invites are dropped, not kept for later. */
    dnd: false,
    /** The user channel is attached, so invites can reach this user. */
    subscribed: false,
    /** A room to open once the chat is on screen (a toast's Join from another page). */
    pendingJoin: null as string | null,
    /** "room|id" of invites that went out and were not answered yet. */
    invited: [] as string[],
    /** The latest invite sent, for the status line under the list. */
    lastInvite: null as { key: string; name: string; room: string } | null,
});

export const invite = reactive(initial());
const timers = new Map<string, ReturnType<typeof setTimeout>>();

export const inviteKey = (room: string, id: number) => `${room}|${id}`;

export function takeJoin(): string | null {
    const room = invite.pendingJoin;
    invite.pendingJoin = null;

    return room;
}

/** The invite went out: "Invited" shows for as long as the toast lasts, then the invite can be sent again. */
export function markInvited(key: string, name: string, room: string): void {
    clearTimeout(timers.get(key));
    timers.set(
        key,
        setTimeout(() => forget(key), INVITE_TOAST_MS),
    );
    forget(key, false);
    invite.invited.push(key);
    invite.lastInvite = { key, name, room };
}

/** The invite is over: the invitee joined the room, or its time is up. */
export function forget(key: string, clearTimer = true): void {
    if (clearTimer) {
        clearTimeout(timers.get(key));
        timers.delete(key);
    }
    invite.invited = invite.invited.filter((entry) => entry !== key);
}

/** Back to the start, for when another user signs in. */
export function resetInvites(): void {
    timers.forEach((timer) => clearTimeout(timer));
    timers.clear();
    Object.assign(invite, initial());
}
