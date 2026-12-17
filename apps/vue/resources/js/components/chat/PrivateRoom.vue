<script setup lang="ts">
import {
    echo,
    useEcho,
    usePresenceChannel,
    useSocketId,
} from '@ably/laravel-echo-vue';
import { useHttp } from '@inertiajs/vue3';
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
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
    PRIVATE_EVENT,
    TEXT,
    TypingTracker,
    WHISPER_MESSAGE,
    WHISPER_TYPING,
    addBroadcast,
    addSent,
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
import { setRoomMembers } from '@/lib/online';
import { privateEvent } from '@/routes';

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
// "Send via server (to others)": off by default and not remembered, like the draft
const viaServer = ref(false);
const socketId = useSocketId();
// The JSON body for POST /api/private-event (sent with the X-XSRF-TOKEN header)
const http = useHttp({
    channelName: props.name,
    message: '',
    to_others: true,
});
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
const pres = usePresenceChannel<'ably'>(props.name);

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

// Share the members with the Online list, which marks who is in the room already
watch(
    () => (state.members ? [...state.members.keys()].map(Number) : null),
    (ids) => setRoomMembers(props.name, ids),
    { immediate: true },
);

onUnmounted(() => {
    setRoomMembers(props.name, null);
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

/**
 * Laravel broadcasts to the other members only (toOthers, using the X-Socket-Id header), so the sender adds
 * its own line. The draft is cleared only once the server accepted the message.
 */
async function sendViaServer(text: string, id: string): Promise<void> {
    try {
        await http
            .transform((data) => ({ ...data, message: text }))
            .submit(privateEvent(), { headers: { 'X-Socket-Id': id } });
        // Keep what the user typed meanwhile: clear the draft only if it is still the text that was sent
        if (draft.value.trim() === text) {
            draft.value = '';
        }
        addSent(state, text);
    } catch (err) {
        console.error(err);
        emit('alert', TEXT.sendError);
    }
}

// Whether Send has to wait for the connection's socket id
const waiting = computed(() => viaServer.value && !socketId.value);

/** Send a client event to the other members; the sender shows its own line unless Echo echoes it back. */
function send(): void {
    const text = draft.value.trim();
    if (!text || waiting.value) {
        return;
    }

    if (viaServer.value && socketId.value) {
        void sendViaServer(text, socketId.value);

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
        <div class="flex flex-wrap items-center gap-x-3 gap-y-1">
            <Label
                title="Posts the message to /api/private-event with this connection's socket id, and Laravel broadcasts it to the other members."
                class="gap-2"
            >
                <Checkbox v-model="viaServer" data-testid="send-via-server" />
                Send via server (to others)
            </Label>
            <span
                v-if="waiting"
                data-testid="send-hint"
                class="text-sm text-muted-foreground"
            >
                Waiting for the connection...
            </span>
        </div>
        <div class="flex justify-between gap-2">
            <Button
                type="button"
                data-testid="send"
                :disabled="waiting"
                @click="send"
            >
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
