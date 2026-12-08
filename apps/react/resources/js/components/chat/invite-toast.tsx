import { router } from '@inertiajs/react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { inviteText } from '@/lib/chat';
import { requestJoin } from '@/lib/invite';
import { dashboard } from '@/routes';

/** The invite toast: Sonner draws custom toasts without a card, so this one draws its own. */
export function InviteToast({
    id,
    from,
    room,
}: {
    id: string | number;
    from: string;
    room: string;
}) {
    const join = () => {
        toast.dismiss(id);
        // The chat opens the room once it is on screen; from another page, go to the chat first
        requestJoin(room);
        if (window.location.pathname !== dashboard().url) {
            router.visit(dashboard());
        }
    };

    return (
        <div
            data-testid="invite-toast"
            className="flex items-center gap-3 rounded-md border bg-popover p-3 text-sm text-popover-foreground shadow-lg"
        >
            <span>{inviteText(from, room)}</span>
            <Button
                type="button"
                size="sm"
                data-testid="invite-join"
                aria-label={`Join ${room}`}
                onClick={join}
            >
                Join
            </Button>
            <Button
                type="button"
                size="sm"
                variant="secondary"
                data-testid="invite-dismiss"
                aria-label={`Dismiss invitation from ${from}`}
                onClick={() => toast.dismiss(id)}
            >
                Dismiss
            </Button>
        </div>
    );
}
