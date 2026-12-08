<script lang="ts">
    import { router } from '@inertiajs/svelte';
    import { toast } from 'svelte-sonner';
    import { Button } from '@/components/ui/button';
    import { inviteText } from '@/lib/chat';
    import { invite } from '@/lib/invite.svelte';
    import { toUrl } from '@/lib/utils';
    import { dashboard } from '@/routes';

    // The invite toast: svelte-sonner draws custom toasts without a card, so this one draws its own.

    let { id, from, room }: { id: string | number; from: string; room: string } = $props();

    function join(): void {
        toast.dismiss(id);
        // The chat opens the room once it is on screen; from another page, go to the chat first
        invite.pendingJoin = room;
        if (window.location.pathname !== toUrl(dashboard())) {
            router.visit(toUrl(dashboard()));
        }
    }
</script>

<div
    data-testid="invite-toast"
    class="flex items-center gap-3 rounded-md border bg-popover p-3 text-sm text-popover-foreground shadow-lg"
>
    <span>{inviteText(from, room)}</span>
    <Button
        type="button"
        size="sm"
        data-testid="invite-join"
        aria-label={`Join ${room}`}
        onclick={join}
    >
        Join
    </Button>
    <Button
        type="button"
        size="sm"
        variant="secondary"
        data-testid="invite-dismiss"
        aria-label={`Dismiss invitation from ${from}`}
        onclick={() => toast.dismiss(id)}
    >
        Dismiss
    </Button>
</div>
