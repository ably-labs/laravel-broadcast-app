// Who is online and who is in each open private room, shared by the components that report it (the Online count,
// the private rooms) and the one that shows it (the Online list). Each channel is subscribed once, by its own
// component: a second presence subscription to a room would keep the user in it after "Leave room".
import { createStore } from '@/lib/store';
import type { Member } from '@/lib/chat';

type OnlineState = {
    /** Everyone in the room-online presence channel, by id; null until its first presence event. */
    users: Map<Member['id'], Member> | null;
    /** The member ids of each open private room that has reported its members. */
    rooms: Record<string, Set<number>>;
};

const store = createStore<OnlineState>({ users: null, rooms: {} });

export const useOnline = store.use;

export function setOnlineUsers(users: OnlineState['users']) {
    store.set((state) => ({ ...state, users }));
}

/** Report a private room's members, or null when it closes. */
export function setRoomMembers(
    room: string,
    members: Map<Member['id'], Member> | null,
) {
    store.set(({ rooms, ...state }) => {
        const { [room]: _, ...others } = rooms;

        return {
            ...state,
            rooms: members
                ? {
                      ...others,
                      [room]: new Set([...members.keys()].map(Number)),
                  }
                : others,
        };
    });
}
