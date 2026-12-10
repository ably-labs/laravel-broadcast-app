<script setup lang="ts">
import { nextTick, ref, watch } from 'vue';
import type { ChatMessage } from '@/lib/chat';

// One room's lines: "[time] " then an italic status, "<b>user</b>: text", "<b>You</b>: text (sent to others
// via server)" in gray, or a bold broadcast.
// User text is rendered as text, never as HTML.

const props = defineProps<{ messages: ChatMessage[] }>();

const list = ref<HTMLElement | null>(null);

function scrollToBottom(): void {
    if (list.value) {
        list.value.scrollTop = list.value.scrollHeight;
    }
}

watch(
    () => props.messages.length,
    () => void nextTick(scrollToBottom),
);

defineExpose({ scrollToBottom });
</script>

<template>
    <div
        ref="list"
        class="h-72 overflow-y-auto rounded-md border border-sidebar-border/70 p-2 text-sm dark:border-sidebar-border"
    >
        <div
            v-for="line in messages"
            :key="line.id"
            data-testid="message"
            :data-kind="line.kind"
            :class="{ 'text-muted-foreground': line.kind === 'sent' }"
        >
            <span data-testid="message-time" class="text-muted-foreground"
                >[{{ line.time }}]</span
            >
            {{ ' ' }}
            <i v-if="line.kind === 'status'">{{ line.text }}</i>
            <template v-else-if="line.kind === 'user'"
                ><b>{{ line.user }}</b>: {{ line.text }}</template
            >
            <template v-else-if="line.kind === 'sent'"
                ><b>You</b>: {{ line.text }}
                <i>(sent to others via server)</i></template
            >
            <b v-else>{{ line.text }}</b>
        </div>
    </div>
</template>
