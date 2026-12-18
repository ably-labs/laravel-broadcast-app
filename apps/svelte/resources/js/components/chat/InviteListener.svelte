<script lang="ts">
    import { useEchoNotification } from '@ably/laravel-echo-svelte';
    import { onDestroy, onMount } from 'svelte';
    import type { ComponentType } from 'svelte';
    import { toast } from 'svelte-sonner';
    import InviteToast from '@/components/chat/InviteToast.svelte';
    import { INVITE_TOAST_MS, INVITE_TYPE, logEvent } from '@/lib/chat';
    import { invite, resetInvites } from '@/lib/invite.svelte';

    // Listens for invites sent to the signed-in user, on whatever page they are. It is mounted once, in the invite
    // root beside the pages, so the user channel stays attached while the user moves between pages, and goes when
    // the user signs out.

    let { userId }: { userId: number } = $props();

    type Invite = { from: string; room: string };

    let lastToastId = 0;

    // The rune keeps the callback it is given, so this reads nothing but its argument and module-level values
    function onInvite({ from, room }: Invite): void {
        lastToastId += 1;
        // A toast id of its own for each delivery: svelte-sonner shows one toast per id, so a doubled delivery would stay visible
        const id = `invite-${lastToastId}`;
        // svelte-sonner types its component as a Svelte 4 class; a Svelte 5 component works the same
        toast.custom(InviteToast as unknown as ComponentType, {
            id,
            duration: INVITE_TOAST_MS,
            componentProps: { id, from, room },
        });
    }

    const notification = useEchoNotification<Invite, 'ably'>(
        () => `App.Models.User.${userId}`,
        onInvite,
        INVITE_TYPE,
    );

    // Browser only: the invite root is created only in the browser (see app.ts), so channel() is set here.
    onMount(() => {
        notification
            .channel()
            .subscribed(() => {
                invite.subscribed = true;
            })
            .listenToAll(logEvent)
            .error((err: unknown) => console.error(err));
    });

    // Do not disturb: stop listening, so invites that arrive meanwhile are dropped, not kept for later
    $effect(() => {
        if (invite.dnd) {
            notification.stopListening();
        } else {
            notification.listen();
        }
    });

    // Another user signing in starts with a clean slate
    onDestroy(resetInvites);
</script>
