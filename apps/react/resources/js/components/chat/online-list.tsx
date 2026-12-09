import { useHttp } from '@inertiajs/react';
import { useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { TEXT, invitedText } from '@/lib/chat';
import {
    clearLastInvite,
    forget,
    inviteKey,
    markInvited,
    useInvite,
} from '@/lib/invite';
import { useOnline } from '@/lib/online';
import { roomInvite } from '@/routes';

type Person = { id: number; name: string };

/**
 * Who is online (everyone but the signed-in user), with an Invite button for each person who is not in the active
 * private room. "Not in the room" is decided here, from the room's members: the server cannot see presence.
 * - no private room active: names only, and a hint
 * - the active room's members not synced yet: names only
 */
export function OnlineList({
    activeRoom,
    me,
    onError,
}: {
    activeRoom: string | null;
    me: number;
    onError: (err: unknown) => void;
}) {
    const { users, rooms } = useOnline();
    const { invited, lastInvite } = useInvite();
    const members = activeRoom ? rooms[activeRoom] : undefined;

    const others: Person[] = [...(users?.values() ?? [])]
        .map((member) => ({
            id: Number(member.id),
            name: member.name ?? `User ${String(member.id)}`,
        }))
        .filter((person) => person.id !== me)
        .sort((a, b) => a.name.localeCompare(b.name));

    // An invite is over once the invitee is in the room
    useEffect(() => {
        if (activeRoom && members) {
            members.forEach((id) => forget(inviteKey(activeRoom, id)));
        }
    }, [activeRoom, members]);

    if (!users) {
        return null;
    }

    const showStatus =
        activeRoom &&
        lastInvite?.room === activeRoom &&
        invited.includes(lastInvite.key);

    return (
        <section
            data-testid="online-panel"
            aria-labelledby="online-heading"
            className="space-y-2 rounded-md border p-3 text-sm"
        >
            <h2 id="online-heading" className="font-semibold">
                Online
            </h2>
            <ul
                data-testid="online-list"
                className="max-h-40 overflow-y-auto lg:max-h-96"
            >
                {others.map((person) => (
                    <li
                        key={person.id}
                        data-testid="online-user"
                        data-user-id={person.id}
                        className="flex items-center gap-2 py-1"
                    >
                        <span>{person.name}</span>
                        {activeRoom && members?.has(person.id) && (
                            <span
                                data-testid="in-room"
                                className="text-muted-foreground"
                            >
                                in {activeRoom}
                            </span>
                        )}
                        {activeRoom && members && !members.has(person.id) && (
                            <InviteButton
                                person={person}
                                room={activeRoom}
                                invited={invited.includes(
                                    inviteKey(activeRoom, person.id),
                                )}
                                onError={onError}
                            />
                        )}
                    </li>
                ))}
            </ul>
            {(!others.length || !activeRoom) && (
                <p data-testid="invite-hint" className="text-muted-foreground">
                    {others.length ? TEXT.inviteHint : TEXT.nobodyOnline}
                </p>
            )}
            <p
                data-testid="invite-status"
                role="status"
                aria-live="polite"
                className="text-muted-foreground"
            >
                {showStatus && invitedText(lastInvite.name, lastInvite.room)}
            </p>
        </section>
    );
}

function InviteButton({
    person,
    room,
    invited,
    onError,
}: {
    person: Person;
    room: string;
    invited: boolean;
    onError: (err: unknown) => void;
}) {
    // The JSON body for POST /api/room-invite (sent with the X-XSRF-TOKEN header)
    const http = useHttp({ user_id: 0, room: '' });

    // The button stays mounted when the active room changes, so the body is set at the moment of sending
    const invite = () => {
        http.transform(() => ({ user_id: person.id, room }));
        http.submit(roomInvite())
            .then(() =>
                markInvited(inviteKey(room, person.id), person.name, room),
            )
            .catch((err: unknown) => {
                clearLastInvite();
                onError(err);
            });
    };

    return (
        <Button
            type="button"
            size="sm"
            variant="outline"
            data-testid="invite"
            aria-label={
                invited
                    ? invitedText(person.name, room)
                    : `Invite ${person.name} to ${room}`
            }
            disabled={invited || http.processing}
            onClick={invite}
        >
            {invited ? 'Invited' : 'Invite'}
        </Button>
    );
}
