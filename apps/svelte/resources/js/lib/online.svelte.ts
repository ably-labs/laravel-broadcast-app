// Who is online and who is in each open private room, shared by the components that report it (the Online count,
// the private rooms) and the one that shows it (the Online list). Each channel is subscribed once, by its own
// component: a second presence subscription to a room would keep the user in it after "Leave room".
import type { Members } from '@/lib/chat';

export const onlineState = $state<{
    /** Everyone in the room-online presence channel; null until its first presence event. */
    users: Members | null;
    /** The member ids of each open private room that has reported its members. */
    rooms: Record<string, number[]>;
}>({ users: null, rooms: {} });

/** Report a private room's member ids, or null when it closes. */
export function setRoomMembers(room: string, ids: number[] | null): void {
    if (ids) {
        onlineState.rooms[room] = ids;
    } else {
        delete onlineState.rooms[room];
    }
}
