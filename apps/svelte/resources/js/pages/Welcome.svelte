<script lang="ts">
    import { Link, page, WhenMounted } from '@inertiajs/svelte';
    import AppHead from '@/components/AppHead.svelte';
    import ChatRooms from '@/components/chat/ChatRooms.svelte';
    import ConnectionBar from '@/components/chat/ConnectionBar.svelte';
    import InviteSwitch from '@/components/chat/InviteSwitch.svelte';
    import { toUrl } from '@/lib/utils';
    import { dashboard, login } from '@/routes';
    import { register } from '@/routes';

    const auth = $derived(page.props.auth);
</script>

<AppHead title="Welcome">
    <link rel="preconnect" href="https://rsms.me/" />
    <link rel="stylesheet" href="https://rsms.me/inter/inter.css" />
</AppHead>

<div
    class="flex min-h-screen flex-col items-center bg-[#FDFDFC] p-6 text-[#1b1b18] lg:justify-center lg:p-8 dark:bg-[#0a0a0a]"
>
    <header
        class="mb-6 w-full max-w-[335px] text-sm not-has-[nav]:hidden lg:max-w-4xl"
    >
        <nav class="flex items-center justify-end gap-4">
            {#if auth.user}
                <Link
                    href={toUrl(dashboard())}
                    class="inline-block rounded-sm border border-[#19140035] px-5 py-1.5 text-sm leading-normal text-[#1b1b18] hover:border-[#1915014a] dark:border-[#3E3E3A] dark:text-[#EDEDEC] dark:hover:border-[#62605b]"
                >
                    Dashboard
                </Link>
            {:else}
                <Link
                    href={toUrl(login())}
                    class="inline-block rounded-sm border border-transparent px-5 py-1.5 text-sm leading-normal text-[#1b1b18] hover:border-[#19140035] dark:text-[#EDEDEC] dark:hover:border-[#3E3E3A]"
                >
                    Log in
                </Link>
                <Link
                    href={toUrl(register())}
                    class="inline-block rounded-sm border border-[#19140035] px-5 py-1.5 text-sm leading-normal text-[#1b1b18] hover:border-[#1915014a] dark:border-[#3E3E3A] dark:text-[#EDEDEC] dark:hover:border-[#62605b]"
                >
                    Register
                </Link>
            {/if}
        </nav>
    </header>
    <div
        class="flex w-full items-center justify-center opacity-100 transition-opacity duration-750 lg:grow starting:opacity-0"
    >
        <main class="w-full max-w-[335px] space-y-4 lg:max-w-4xl">
            <div class="flex flex-wrap items-center gap-x-4 gap-y-1">
                <!-- Echo row, rendered only after mount in the browser: https://inertiajs.com/docs/v3/advanced/server-side-rendering#client-only-components -->
                <WhenMounted>
                    <ConnectionBar />
                    {#if auth.user}
                        <InviteSwitch />
                    {/if}
                </WhenMounted>
            </div>
            <ChatRooms mode="public" />
        </main>
    </div>
    <div class="hidden h-14.5 lg:block"></div>
</div>
