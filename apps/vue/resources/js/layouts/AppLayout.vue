<script setup lang="ts">
import { usePage, WhenMounted } from '@inertiajs/vue3';
import { computed } from 'vue';
import ConnectionBar from '@/components/chat/ConnectionBar.vue';
import InviteSwitch from '@/components/chat/InviteSwitch.vue';
import OnlineMembers from '@/components/chat/OnlineMembers.vue';
import AppLayout from '@/layouts/app/AppSidebarLayout.vue';
import type { BreadcrumbItem } from '@/types';

const { breadcrumbs = [] } = defineProps<{
    breadcrumbs?: BreadcrumbItem[];
}>();

// The layout persists across visits between its pages, so the connection bar and the "Online"
// presence stay connected; logging out lands on the Welcome page, which has no layout.
const page = usePage();
const signedIn = computed(() => Boolean(page.props.auth.user));
</script>

<template>
    <AppLayout :breadcrumbs="breadcrumbs">
        <div class="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 pt-2">
            <!-- Echo row, rendered only after mount in the browser: https://inertiajs.com/docs/v3/advanced/server-side-rendering#client-only-components -->
            <WhenMounted>
                <ConnectionBar />
                <template v-if="signedIn">
                    <OnlineMembers />
                    <InviteSwitch />
                </template>
            </WhenMounted>
        </div>
        <slot />
    </AppLayout>
</template>
