<script setup lang="ts">
import { usePresenceChannel } from '@ably/laravel-echo-vue';
import { computed, onMounted, onUnmounted } from 'vue';
import { ONLINE_ROOM, replaceMembers } from '@/lib/chat';
import type { Member } from '@/lib/chat';
import { onlineState, onlineUsers } from '@/lib/online';

// Signed-in users stay in the room-online presence channel while the app layout is mounted: the
// "Online: N" count. Logging out leaves it, because the logout lands on the Welcome page, which has
// no app layout.

const presence = usePresenceChannel<'ably'>(ONLINE_ROOM);

// The member set: here() replaces it, joining() adds to it, leaving() removes from it. It is shared with the
// Online list, and this component is the only subscriber to the channel.
const count = computed(() =>
    onlineState.seen ? String(onlineUsers.size) : '–',
);

// Renders after mount only (WhenMounted in the app layout): the composable subscribed during setup, so channel() is set here
onMounted(() => {
    presence
        .channel()
        .here((members: Member[], err?: unknown) => {
            if (err) {
                return console.error(err);
            }
            replaceMembers(onlineUsers, members);
            onlineState.seen = true;
        })
        .joining((member: Member) => {
            onlineUsers.set(member?.id, member);
            onlineState.seen = true;
        })
        .leaving((member: Member) => {
            onlineUsers.delete(member?.id);
            onlineState.seen = true;
        })
        .error((err: unknown) => console.error(err));
});

onUnmounted(() => {
    onlineUsers.clear();
    onlineState.seen = false;
});
</script>

<template>
    <span class="text-sm">
        Online: <span data-testid="online-count">{{ count }}</span>
    </span>
</template>
