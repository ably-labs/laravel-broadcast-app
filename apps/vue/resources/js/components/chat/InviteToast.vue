<script setup lang="ts">
import { router } from '@inertiajs/vue3';
import { toast } from 'vue-sonner';
import { Button } from '@/components/ui/button';
import { inviteText } from '@/lib/chat';
import { invite } from '@/lib/invite';
import { dashboard } from '@/routes';

// The invite toast: Sonner draws custom toasts without a card, so this one draws its own.

const props = defineProps<{
    id: string | number;
    from: string;
    room: string;
}>();

function join(): void {
    toast.dismiss(props.id);
    // The chat opens the room once it is on screen; from another page, go to the chat first
    invite.pendingJoin = props.room;
    if (window.location.pathname !== dashboard().url) {
        router.visit(dashboard());
    }
}
</script>

<template>
    <div
        data-testid="invite-toast"
        class="flex items-center gap-3 rounded-md border bg-popover p-3 text-sm text-popover-foreground shadow-lg"
    >
        <span>{{ inviteText(from, room) }}</span>
        <Button
            type="button"
            size="sm"
            data-testid="invite-join"
            :aria-label="`Join ${room}`"
            @click="join"
        >
            Join
        </Button>
        <Button
            type="button"
            size="sm"
            variant="secondary"
            data-testid="invite-dismiss"
            :aria-label="`Dismiss invitation from ${from}`"
            @click="toast.dismiss(id)"
        >
            Dismiss
        </Button>
    </div>
</template>
