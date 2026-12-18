<script setup lang="ts">
import { useEchoNotification } from '@ably/laravel-echo-vue';
import { onMounted, onUnmounted, watch } from 'vue';
import { toast } from 'vue-sonner';
import InviteToast from '@/components/chat/InviteToast.vue';
import { INVITE_TOAST_MS, INVITE_TYPE, logEvent } from '@/lib/chat';
import { invite, resetInvites } from '@/lib/invite';

// Listens for invites sent to the signed-in user, on whatever page they are. It is mounted once, in the invite
// root beside the pages, so the user channel stays attached while the user moves between pages, and goes when
// the user signs out.

const props = defineProps<{ userId: number }>();

type Invite = { from: string; room: string };

let lastToastId = 0;

// The composable keeps the callback it is given, so this reads nothing but its argument and module-level values
function onInvite({ from, room }: Invite): void {
    lastToastId += 1;
    // A toast id of its own for each delivery: Sonner shows one toast per id, so a doubled delivery would stay visible
    const id = `invite-${lastToastId}`;
    toast.custom(InviteToast, {
        id,
        duration: INVITE_TOAST_MS,
        componentProps: { id, from, room },
    });
}

const notification = useEchoNotification<Invite, 'ably'>(
    `App.Models.User.${props.userId}`,
    onInvite,
    INVITE_TYPE,
);

// Browser only: the invite root is created only in the browser (see app.ts), so channel() is set here.
onMounted(() => {
    notification
        .channel()
        .subscribed(() => {
            invite.subscribed = true;
        })
        .listenToAll(logEvent)
        .error((err: unknown) => console.error(err));
});

// Do not disturb: stop listening, so invites that arrive meanwhile are dropped, not kept for later
watch(
    () => invite.dnd,
    (dnd) => (dnd ? notification.stopListening() : notification.listen()),
);

// Another user signing in starts with a clean slate
onUnmounted(resetInvites);
</script>

<template></template>
