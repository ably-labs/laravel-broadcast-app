<script setup lang="ts">
import { router, usePage } from '@inertiajs/vue3';
import { computed, ref, watch } from 'vue';
import ChatDialog from '@/components/chat/ChatDialog.vue';
import OnlineList from '@/components/chat/OnlineList.vue';
import PrivateRoom from '@/components/chat/PrivateRoom.vue';
import PublicRoom from '@/components/chat/PublicRoom.vue';
import { Button } from '@/components/ui/button';
import {
    RESERVED_ROOMS,
    TEXT,
    errorStatus,
    findRoom,
    removeRoom,
} from '@/lib/chat';
import type { RoomRef, RoomType } from '@/lib/chat';
import { invite, takeJoin } from '@/lib/invite';
import { dashboard, register } from '@/routes';

// The chat: "public" mode (the Welcome page) has public rooms only; "full" mode (the dashboard) adds
// private rooms for the signed-in user. Each open room is one tab and one mounted component; inactive
// panes stay mounted and hidden, so their channels, messages and drafts are kept.

const props = defineProps<{ mode: 'public' | 'full' }>();

const page = usePage();
// The kit types auth.user as always set, but it is null for guests
const user = computed(() => page.props.auth.user ?? null);

const rooms = ref<RoomRef[]>([]);
const activeId = ref<number | null>(null);
const dialog = ref<InstanceType<typeof ChatDialog> | null>(null);
let nextRoomId = 1;

function open(type: RoomType, name: string): void {
    const existing = findRoom(rooms.value, type, name);
    if (existing) {
        activeId.value = existing.id;

        return;
    }

    const room = { id: nextRoomId++, name, type };
    rooms.value = [...rooms.value, room];
    activeId.value = room.id;
}

function remove(id: number): boolean {
    const exists = rooms.value.some((room) => room.id === id);
    const next = removeRoom(rooms.value, id, activeId.value);
    rooms.value = next.rooms;
    activeId.value = next.activeId;

    return exists;
}

async function joinPublic(): Promise<void> {
    const name = await dialog.value?.prompt(TEXT.publicPrompt);
    if (name) {
        open('public', name);
    }
}

async function joinPrivate(): Promise<void> {
    if (!user.value) {
        const confirmed = await dialog.value?.confirm(
            TEXT.guest,
            TEXT.guestConfirm,
            TEXT.guestCancel,
        );
        if (confirmed) {
            router.visit(register());
        }

        return;
    }

    // Private rooms live on the dashboard, inside the signed-in layout
    if (props.mode === 'public') {
        router.visit(dashboard());

        return;
    }

    const name = await dialog.value?.prompt(TEXT.privatePrompt);
    if (!name) {
        return;
    }

    if (RESERVED_ROOMS.includes(name)) {
        await dialog.value?.alert(TEXT.private403);

        return;
    }

    open('private', name);
}

/** Leaving a room: the room component has left its channels; remove its tab. */
function onLeave(id: number): void {
    remove(id);
}

/** A channel error: remove the room (its component unmounts and leaves the channels), then say why. */
function onError(id: number, type: RoomType, err: unknown): void {
    console.error(err);
    if (!remove(id)) {
        return;
    }

    if (type === 'public') {
        void dialog.value?.alert(
            errorStatus(err) === 401 ? TEXT.public401 : TEXT.publicError,
        );
    } else {
        void dialog.value?.alert(
            errorStatus(err) === 403 ? TEXT.private403 : TEXT.privateError,
        );
    }
}

function onAlert(text: string): void {
    void dialog.value?.alert(text);
}

function onInviteError(err: unknown): void {
    console.error(err);
    onAlert(TEXT.inviteError);
}

// The Online list offers invites to the active room when it is private
const activePrivate = computed(() => {
    const active = rooms.value.find((room) => room.id === activeId.value);

    return active?.type === 'private' ? active.name : null;
});

// A toast's Join from another page asks for its room to open here
watch(
    () => invite.pendingJoin,
    (pending) => {
        const name =
            pending && props.mode === 'full' && user.value ? takeJoin() : null;
        if (name) {
            open('private', name);
        }
    },
    { immediate: true },
);
</script>

<template>
    <div :class="mode === 'full' && user ? 'lg:flex lg:gap-6' : undefined">
        <div data-testid="chat" :data-mode="mode" class="min-w-0 flex-1">
            <div class="flex flex-wrap gap-2">
                <Button
                    type="button"
                    data-testid="join-public"
                    @click="joinPublic"
                >
                    Join public room
                </Button>
                <Button
                    type="button"
                    data-testid="join-private"
                    @click="joinPrivate"
                >
                    Join private room
                </Button>
            </div>

            <div role="tablist" class="mt-4 flex flex-wrap gap-1 border-b">
                <button
                    v-for="room in rooms"
                    :key="room.id"
                    type="button"
                    role="tab"
                    data-testid="tab"
                    :data-type="room.type"
                    :data-room="room.name"
                    :aria-selected="room.id === activeId ? 'true' : 'false'"
                    class="-mb-px rounded-t-md border border-transparent px-3 py-2 text-sm hover:bg-accent aria-selected:border-border aria-selected:border-b-background aria-selected:bg-background aria-selected:font-semibold"
                    @click="activeId = room.id"
                >
                    {{ room.name }} ({{ room.type }})
                </button>
            </div>

            <template v-for="room in rooms" :key="room.id">
                <PublicRoom
                    v-if="room.type === 'public'"
                    :id="room.id"
                    :name="room.name"
                    :active="room.id === activeId"
                    @leave="onLeave"
                    @error="(id, err) => onError(id, 'public', err)"
                    @alert="onAlert"
                />
                <PrivateRoom
                    v-else-if="user && mode === 'full'"
                    :id="room.id"
                    :name="room.name"
                    :me="user.name"
                    :me-id="user.id"
                    :active="room.id === activeId"
                    @leave="onLeave"
                    @error="(id, err) => onError(id, 'private', err)"
                    @alert="onAlert"
                />
            </template>

            <ChatDialog ref="dialog" />
        </div>
        <aside
            v-if="mode === 'full' && user"
            class="mt-3 shrink-0 lg:mt-0 lg:w-64"
        >
            <OnlineList
                :active-room="activePrivate"
                :me="user.id"
                @error="onInviteError"
            />
        </aside>
    </div>
</template>
