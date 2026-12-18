import { useEchoNotification } from '@ably/laravel-echo-react';
import { router } from '@inertiajs/react';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { InviteToast } from '@/components/chat/invite-toast';
import { INVITE_TOAST_MS, INVITE_TYPE, logEvent } from '@/lib/chat';
import { resetInvites, setSubscribed, useInvite } from '@/lib/invite';

type Invite = { from: string; room: string };

let lastToastId = 0;

// The hook keeps the callback of its first render, so this reads nothing but its argument and module-level values
function onInvite({ from, room }: Invite) {
    lastToastId += 1;
    // A toast id of its own for each delivery: Sonner shows one toast per id, so a doubled delivery would stay visible
    toast.custom((id) => <InviteToast id={id} from={from} room={room} />, {
        id: `invite-${lastToastId}`,
        duration: INVITE_TOAST_MS,
    });
}

/**
 * Listens for invites sent to the signed-in user, on whatever page they are. It is mounted once at the app root, so
 * the user channel stays attached while the user moves between pages, and goes when the user signs out.
 */
function InviteListener({ userId }: { userId: number }) {
    const { dnd } = useInvite();
    const notification = useEchoNotification<Invite, 'ably'>(
        `App.Models.User.${userId}`,
        onInvite,
        INVITE_TYPE,
    );

    // Declared after the hook, so its effect has already subscribed and channel() is set
    useEffect(() => {
        const channel = notification.channel();
        if (!channel) {
            return;
        }

        let closed = false;
        channel
            .subscribed(() => {
                if (!closed) {
                    setSubscribed(true);
                }
            })
            .listenToAll(logEvent)
            .error((err: unknown) => console.error(err));

        return () => {
            closed = true;
        };
    }, [notification]);

    // Do not disturb: stop listening, so invites that arrive meanwhile are dropped, not kept for later
    useEffect(() => {
        if (dnd) {
            notification.stopListening();
        } else {
            notification.listen();
        }
    }, [dnd, notification]);

    // Another user signing in starts with a clean slate
    useEffect(() => resetInvites, []);

    return null;
}

/** Renders the listener while someone is signed in. Outside the page, it follows the signed-in user through visits. */
export function InviteRoot({
    initialUserId,
}: {
    initialUserId: number | null;
}) {
    const [userId, setUserId] = useState(initialUserId);

    useEffect(
        () =>
            router.on('navigate', (event) => {
                setUserId(
                    (
                        event.detail.page.props.auth as
                            | { user?: { id: number } | null }
                            | undefined
                    )?.user?.id ?? null,
                );
            }),
        [],
    );

    return userId === null ? null : (
        <InviteListener key={userId} userId={userId} />
    );
}
