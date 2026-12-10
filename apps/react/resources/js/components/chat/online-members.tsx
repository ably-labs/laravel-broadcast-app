import { usePresenceChannel } from '@ably/laravel-echo-react';
import { useEffect, useReducer } from 'react';
import { ONLINE_ROOM, membersReducer } from '@/lib/chat';
import type { Member } from '@/lib/chat';
import { setOnlineUsers } from '@/lib/online';

/**
 * "Online: N", the signed-in users in the app. It stays in the room-online presence channel while the app layout
 * is mounted, so it leaves on logout, when the layout unmounts.
 */
export function OnlineMembers() {
    const [members, updateMembers] = useReducer(membersReducer, null);
    const online = usePresenceChannel<'ably'>(ONLINE_ROOM);

    // The hook subscribes in its own effect, so the channel exists here (and only in the browser)
    useEffect(() => {
        const channel = online.channel();
        if (!channel) {
            return;
        }

        let closed = false;
        channel
            .here((list: Member[], err?: unknown) => {
                if (err) {
                    console.error(err);
                } else if (!closed) {
                    updateMembers({ type: 'here', members: list });
                }
            })
            .joining((member: Member) => {
                if (!closed) {
                    updateMembers({ type: 'joining', member });
                }
            })
            .leaving((member: Member) => {
                if (!closed) {
                    updateMembers({ type: 'leaving', member });
                }
            })
            .error((err: unknown) => console.error(err));

        return () => {
            closed = true;
        };
    }, [online]);

    // Share the members with the Online list; this component is the only subscriber to the channel
    useEffect(() => {
        setOnlineUsers(members);
    }, [members]);
    useEffect(() => () => setOnlineUsers(null), []);

    return (
        <span>
            Online:{' '}
            <span data-testid="online-count">
                {members ? members.size : '–'}
            </span>
        </span>
    );
}
