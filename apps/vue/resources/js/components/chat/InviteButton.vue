<script setup lang="ts">
import { useHttp } from '@inertiajs/vue3';
import { Button } from '@/components/ui/button';
import { invitedText } from '@/lib/chat';
import { invite, inviteKey, markInvited } from '@/lib/invite';
import { roomInvite } from '@/routes';

const props = defineProps<{
    userId: number;
    name: string;
    room: string;
    invited: boolean;
}>();
const emit = defineEmits<{ error: [err: unknown] }>();

// The JSON body for POST /api/room-invite (sent with the X-XSRF-TOKEN header)
const http = useHttp({ user_id: 0, room: '' });

// The button stays mounted when the active room changes, so the body is set at the moment of sending
async function send(): Promise<void> {
    try {
        await http
            .transform(() => ({ user_id: props.userId, room: props.room }))
            .submit(roomInvite());
        markInvited(
            inviteKey(props.room, props.userId),
            props.name,
            props.room,
        );
    } catch (err) {
        // The line about an earlier invite would be stale now
        invite.lastInvite = null;
        emit('error', err);
    }
}
</script>

<template>
    <Button
        type="button"
        size="sm"
        variant="outline"
        data-testid="invite"
        :aria-label="
            invited ? invitedText(name, room) : `Invite ${name} to ${room}`
        "
        :disabled="invited || http.processing"
        @click="send"
    >
        {{ invited ? 'Invited' : 'Invite' }}
    </Button>
</template>
