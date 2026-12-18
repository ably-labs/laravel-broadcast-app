// Who is online and who is in each open private room, shared by the components that report it (the Online count,
// the private rooms) and the one that shows it (the Online list). Each channel is subscribed once, by its own
// component: a second presence subscription to a room would keep the user in it after "Leave room".
import { reactive } from 'vue';
import type { Member } from '@/lib/chat';

/** Everyone in the room-online presence channel, by id. */
export const onlineUsers = reactive(new Map<Member['id'], Member>());

export const onlineState = reactive({
    /** Whether the first presence event has arrived: until then nothing is known, which is not the same as empty. */
    seen: false,
    /** The member ids of each open private room that has reported its members. */
    rooms: {} as Record<string, number[]>,
});

/** Report a private room's member ids, or null when it closes. */
export function setRoomMembers(room: string, ids: number[] | null): void {
    if (ids) {
        onlineState.rooms[room] = ids;
    } else {
        delete onlineState.rooms[room];
    }
}
