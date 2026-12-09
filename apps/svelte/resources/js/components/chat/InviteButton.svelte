<script lang="ts">
    import { useHttp } from '@inertiajs/svelte';
    import { Button } from '@/components/ui/button';
    import { invitedText } from '@/lib/chat';
    import { invite, inviteKey, markInvited } from '@/lib/invite.svelte';
    import { roomInvite } from '@/routes';

    let {
        userId,
        name,
        room,
        invited,
        onerror,
    }: {
        userId: number;
        name: string;
        room: string;
        invited: boolean;
        onerror: (err: unknown) => void;
    } = $props();

    // The JSON body for POST /api/room-invite (sent with the X-XSRF-TOKEN header)
    const http = useHttp(() => ({ user_id: 0, room: '' }));

    // The button stays mounted when the active room changes, so the body is set at the moment of sending
    async function send(): Promise<void> {
        try {
            await http
                .transform(() => ({ user_id: userId, room }))
                .submit(roomInvite());
            markInvited(inviteKey(room, userId), name, room);
        } catch (err) {
            // The line about an earlier invite would be stale now
            invite.lastInvite = null;
            onerror(err);
        }
    }
</script>

<Button
    type="button"
    size="sm"
    variant="outline"
    data-testid="invite"
    aria-label={invited ? invitedText(name, room) : `Invite ${name} to ${room}`}
    disabled={invited || http.processing}
    onclick={() => void send()}
>
    {invited ? 'Invited' : 'Invite'}
</Button>
