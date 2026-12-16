<script lang="ts">
    import { page, WhenMounted } from '@inertiajs/svelte';
    import type { Snippet } from 'svelte';
    import ConnectionBar from '@/components/chat/ConnectionBar.svelte';
    import InviteSwitch from '@/components/chat/InviteSwitch.svelte';
    import OnlineMembers from '@/components/chat/OnlineMembers.svelte';
    import AppLayout from '@/layouts/app/AppSidebarLayout.svelte';
    import type { BreadcrumbItem } from '@/types';

    let {
        breadcrumbs = [],
        children,
    }: {
        breadcrumbs?: BreadcrumbItem[];
        children?: Snippet;
    } = $props();

    // The layout persists across visits between its pages, so the connection bar and the "Online"
    // presence stay connected; logging out lands on the Welcome page, which has no layout.
    const signedIn = $derived(Boolean(page.props.auth.user));
</script>

<AppLayout {breadcrumbs}>
    <div class="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 pt-2">
        <!-- Echo row, rendered only after mount in the browser: https://inertiajs.com/docs/v3/advanced/server-side-rendering#client-only-components -->
        <WhenMounted>
            <ConnectionBar />
            {#if signedIn}
                <OnlineMembers />
                <InviteSwitch />
            {/if}
        </WhenMounted>
    </div>
    {@render children?.()}
</AppLayout>
