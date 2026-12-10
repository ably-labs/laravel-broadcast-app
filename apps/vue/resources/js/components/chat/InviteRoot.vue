<script setup lang="ts">
import { router } from '@inertiajs/vue3';
import { onUnmounted, ref } from 'vue';
import InviteListener from '@/components/chat/InviteListener.vue';
import { Toaster } from '@/components/ui/sonner';

// Renders the toasts, and the invite listener while someone is signed in. It lives outside the pages (see app.ts),
// so the listener is not mounted again on each page, and follows the signed-in user through the visits.

const props = defineProps<{ initialUserId: number | null }>();

const userId = ref(props.initialUserId);

const stop = router.on('navigate', (event) => {
    userId.value =
        (
            event.detail.page.props.auth as
                | { user?: { id: number } | null }
                | undefined
        )?.user?.id ?? null;
});
onUnmounted(stop);
</script>

<template>
    <Toaster />
    <InviteListener v-if="userId !== null" :key="userId" :user-id="userId" />
</template>
