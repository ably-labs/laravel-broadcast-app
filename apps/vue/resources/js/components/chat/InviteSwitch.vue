<script setup lang="ts">
import { computed } from 'vue';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { invite } from '@/lib/invite';

// The Do not disturb switch and whether invites can reach this user. The listener itself is InviteListener.

const LABELS = {
    connecting: 'connecting...',
    listening: 'on',
    dnd: 'off (do not disturb)',
};
const state = computed(() =>
    !invite.subscribed ? 'connecting' : invite.dnd ? 'dnd' : 'listening',
);
</script>

<template>
    <Label class="gap-2">
        <Checkbox v-model="invite.dnd" data-testid="dnd" />
        Do not disturb
    </Label>
    <span data-testid="invite-state" :data-state="state">
        Invites: {{ LABELS[state] }}
    </span>
</template>
