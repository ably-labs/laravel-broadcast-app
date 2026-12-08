<script lang="ts">
    import { router } from '@inertiajs/svelte';
    import { onMount } from 'svelte';
    import InviteListener from '@/components/chat/InviteListener.svelte';
    import { Toaster } from '@/components/ui/sonner';

    // Renders the toasts, and the invite listener while someone is signed in. It lives outside the pages (see app.ts),
    // so the listener is not mounted again on each page, and follows the signed-in user through the visits.

    let { initialUserId }: { initialUserId: number | null } = $props();

    // svelte-ignore state_referenced_locally
    let userId = $state(initialUserId);

    onMount(() =>
        router.on('navigate', (event) => {
            userId =
                (event.detail.page.props.auth as { user?: { id: number } | null } | undefined)?.user?.id ?? null;
        }),
    );
</script>

<Toaster />
{#if userId !== null}
    {#key userId}
        <InviteListener {userId} />
    {/key}
{/if}
