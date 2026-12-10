<script setup lang="ts">
import { Head } from '@inertiajs/vue3';
import ChatRooms from '@/components/chat/ChatRooms.vue';
import { dashboard } from '@/routes';

defineOptions({
    layout: {
        breadcrumbs: [
            {
                title: 'Dashboard',
                href: dashboard(),
            },
        ],
    },
});
</script>

<template>
    <Head title="Dashboard" />

    <div
        class="flex h-full flex-1 flex-col gap-4 overflow-x-auto rounded-xl p-4"
    >
        <ChatRooms mode="full" />
    </div>
</template>
