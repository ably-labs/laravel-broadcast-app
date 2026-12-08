<script setup lang="ts">
import { echo, useEcho, useEchoPresence } from '@ably/laravel-echo-vue';
import {
    computed,
    nextTick,
    onMounted,
    onUnmounted,
    reactive,
    ref,
    watch,
} from 'vue';
import MessageList from '@/components/chat/MessageList.vue';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
    PRIVATE_EVENT,
    TEXT,
    TypingTracker,
    WHISPER_MESSAGE,
    WHISPER_TYPING,
    addBroadcast,
    addStatus,
    addUser,
    logEvent,
    memberJoined,
    memberLeft,
    newRoomState,
    setMembers,
    throttle,
    typingText,
} from '@/lib/chat';
import type { Member, Whisper } from '@/lib/chat';

// One joined private room: two Echo channels of the same name. The private channel carries
// PrivateMessageEvent and the client events (whispers); the presence channel gives the member list.

const props = defineProps<{
    id: number;
    name: string;
    me: string;
    meId: number;
    active: boolean;
}>();
const emit = defineEmits<{
    leave: [id: number];
    error: [id: number, err: unknown];
    alert: [text: string];
}>();

const state = reactive(newRoomState());
const draft = ref('');
const list = ref<InstanceType<typeof MessageList> | null>(null);
const input = ref<{ $el: HTMLInputElement } | null>(null);

// A plain object, not reactive state: it only reports the names through its callback
const typing = new TypingTracker((names) => {
    state.typingNames = names;
});

// The room name is fixed for this component: a new join mounts a new one
const priv = useEcho<{ message?: unknown }, 'ably'>(
    props.name,
    PRIVATE_EVENT,
    (data) => addBroadcast(state, data?.message),
);
const pres = useEchoPresence<unknown, 'ably'>(props.name);

const memberCount = computed(() =>
    state.members ? String(state.members.size) : '–',
);
const memberNames = computed(() =>
    [...(state.members?.values() ?? [])].map(
        (member) => member?.name ?? String(member?.id),
    ),
);

const onMessage = (data: Whisper) => addUser(state, data?.user, data?.message);
const onTyping = (data: Whisper) => {
    if (data?.user && data.id !== props.meId) {
        typing.seen(data.user);
    }
};

// Client only: during server rendering the composables subscribe to nothing and channel() is null.
// On the client they subscribed during setup, so channel() is set here, before any attach result arrives.
// Presence callbacks can't be removed, so they are registered once per channel object.
onMounted(() => {
    priv.channel()
        .subscribed(() =>
            addStatus(state, `Subscribed to private room ${props.name}`),
        )
        .listenToAll(logEvent)
        .listenForWhisper(WHISPER_MESSAGE, onMessage)
        .listenForWhisper(WHISPER_TYPING, onTyping)
        .error((err: unknown) => emit('error', props.id, err));

    pres.channel()
        .here((members: Member[], err?: unknown) =>
            err ? console.error(err) : setMembers(state, members),
        )
        .joining((member: Member) => memberJoined(state, member))
        .leaving((member: Member) => memberLeft(state, member))
        .listenToAll(logEvent)
        .error((err: unknown) => console.error(err));

    if (props.active) {
        focus();
    }
});

onUnmounted(() => {
    priv.channel().stopListeningForWhisper(WHISPER_MESSAGE, onMessage);
    priv.channel().stopListeningForWhisper(WHISPER_TYPING, onTyping);
    typing.dispose();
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

const sendTyping = throttle(() =>
    priv.channel().whisper(WHISPER_TYPING, { user: props.me, id: props.meId }),
);

function onKeydown(event: KeyboardEvent): void {
    if (event.key === 'Enter') {
        send();
    } else if (event.key.length === 1) {
        sendTyping();
    }
}

/** Send a client event to the other members; the sender shows its own line unless Echo echoes it back. */
function send(): void {
    const text = draft.value.trim();
    if (!text) {
        return;
    }

    draft.value = '';

    priv.channel().whisper(
        WHISPER_MESSAGE,
        { user: props.me, message: text },
        (err: unknown) => {
            if (err) {
                console.error(err);
                emit('alert', TEXT.sendError);
            } else if (!echo<'ably'>().options.echoMessages) {
                addUser(state, props.me, text);
            }
        },
    );
}

/** Leave only this tab's two channels (never leave(), which would also drop a public room of the same name). */
function leave(): void {
    priv.leaveChannel();
    pres.leaveChannel();
    emit('leave', props.id);
}
</script>

<template>
    <div
        role="tabpanel"
        data-testid="pane"
        data-type="private"
        :data-room="name"
        :hidden="!active"
        class="mt-3 space-y-2"
    >
        <MessageList ref="list" :messages="state.messages" />
        <div data-testid="typing" class="h-5 text-sm text-muted-foreground">
            {{ typingText(state.typingNames) }}
        </div>
        <div class="text-sm">
            Members in chat:
            <span data-testid="member-count">{{ memberCount }}</span>
        </div>
        <ul
            data-testid="member-list"
            class="flex flex-wrap gap-2 text-sm text-muted-foreground"
        >
            <li v-for="(memberName, index) in memberNames" :key="index">
                {{ memberName }}
            </li>
        </ul>
        <Input
            data-testid="client-name"
            :model-value="me"
            placeholder="Client name..."
            readonly
            class="bg-muted"
        />
        <Input
            ref="input"
            v-model="draft"
            data-testid="message-input"
            placeholder="Message..."
            autocomplete="off"
            @keydown="onKeydown"
        />
        <div class="flex justify-between gap-2">
            <Button type="button" data-testid="send" @click="send">
                Send client message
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
