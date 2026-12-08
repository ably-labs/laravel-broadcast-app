<script setup lang="ts">
import { useEchoPublic } from '@ably/laravel-echo-vue';
import { useHttp } from '@inertiajs/vue3';
import { nextTick, onMounted, reactive, ref, watch } from 'vue';
import MessageList from '@/components/chat/MessageList.vue';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
    PUBLIC_EVENT,
    TEXT,
    addBroadcast,
    addStatus,
    logEvent,
    newRoomState,
} from '@/lib/chat';
import { publicEvent } from '@/routes';

// One joined public room: one Echo public channel. Messages are sent through Laravel
// (POST /api/public-event), which broadcasts PublicMessageEvent to every subscriber, the sender included.

const props = defineProps<{ id: number; name: string; active: boolean }>();
const emit = defineEmits<{
    leave: [id: number];
    error: [id: number, err: unknown];
    alert: [text: string];
}>();

const state = reactive(newRoomState());
const list = ref<InstanceType<typeof MessageList> | null>(null);
const input = ref<{ $el: HTMLInputElement } | null>(null);

// The room name is fixed for this component: a new join mounts a new one
const pub = useEchoPublic<{ message?: unknown }, 'ably'>(
    props.name,
    PUBLIC_EVENT,
    (data) => addBroadcast(state, data?.message),
);

// One request helper per room, so each tab keeps its own draft
const http = useHttp({ channelName: props.name, message: '' });

// Client only: during server rendering the composable subscribes to nothing and channel() is null.
// On the client it subscribed during setup, so channel() is set here, before any attach result arrives.
onMounted(() => {
    pub.channel()
        .subscribed(() =>
            addStatus(state, `Subscribed to public room ${props.name}`),
        )
        .listenToAll(logEvent)
        .error((err: unknown) => emit('error', props.id, err));

    if (props.active) {
        focus();
    }
});

function focus(): void {
    void nextTick(() => {
        list.value?.scrollToBottom();
        input.value?.$el.focus();
    });
}

watch(
    () => props.active,
    (active) => active && focus(),
);

async function broadcast(): Promise<void> {
    const text = http.message.trim();
    if (!text) {
        return;
    }

    // Clear the draft now; a successful submit makes the submitted data the form's defaults, so reset()
    // would bring the sent text back
    http.message = '';

    try {
        await http
            .transform((data) => ({ ...data, message: text }))
            .submit(publicEvent());
    } catch (err) {
        console.error(err);
        emit('alert', TEXT.sendError);
    }
}

function leave(): void {
    pub.leaveChannel();
    emit('leave', props.id);
}
</script>

<template>
    <div
        role="tabpanel"
        data-testid="pane"
        data-type="public"
        :data-room="name"
        :hidden="!active"
        class="mt-3 space-y-2"
    >
        <MessageList ref="list" :messages="state.messages" />
        <Input
            ref="input"
            v-model="http.message"
            data-testid="message-input"
            placeholder="Message..."
            autocomplete="off"
            @keydown.enter="broadcast"
        />
        <div class="flex justify-between gap-2">
            <Button type="button" data-testid="send" @click="broadcast">
                Broadcast message
            </Button>
            <Button
                type="button"
                variant="secondary"
                data-testid="leave"
                @click="leave"
            >
                Leave room
            </Button>
        </div>
    </div>
</template>
