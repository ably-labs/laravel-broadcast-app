<script setup lang="ts">
import { useEchoPresence } from '@ably/laravel-echo-vue';
import { computed, onMounted, reactive } from 'vue';
import { ONLINE_ROOM, replaceMembers } from '@/lib/chat';
import type { Member } from '@/lib/chat';

// Signed-in users stay in the room-online presence channel while the app layout is mounted: the
// "Online: N" count. Logging out leaves it, because the logout lands on the Welcome page, which has
// no app layout.

const presence = useEchoPresence<unknown, 'ably'>(ONLINE_ROOM);

// The member set: here() replaces it, joining() adds to it, leaving() removes from it
const online = reactive(new Map<Member['id'], Member>());
const state = reactive({ seen: false });

const count = computed(() => (state.seen ? String(online.size) : '–'));

// Client only: during server rendering the composable subscribes to nothing and channel() is null
onMounted(() => {
    presence
        .channel()
        .here((members: Member[], err?: unknown) => {
            if (err) {
                return console.error(err);
            }
            replaceMembers(online, members);
            state.seen = true;
        })
        .joining((member: Member) => {
            online.set(member?.id, member);
            state.seen = true;
        })
        .leaving((member: Member) => {
            online.delete(member?.id);
            state.seen = true;
        })
        .error((err: unknown) => console.error(err));
});
</script>

<template>
    <span class="text-sm">
        Online: <span data-testid="online-count">{{ count }}</span>
    </span>
</template>
