<script setup lang="ts">
import { computed, watch } from 'vue';
import InviteButton from '@/components/chat/InviteButton.vue';
import { TEXT, invitedText } from '@/lib/chat';
import { forget, invite, inviteKey } from '@/lib/invite';
import { onlineState, onlineUsers } from '@/lib/online';

// Who is online (everyone but the signed-in user), with an Invite button for each person who is not in the active
// private room. "Not in the room" is decided here, from the room's members: the server cannot see presence.
// - no private room active: names only, and a hint
// - the active room's members not synced yet: names only

const props = defineProps<{ activeRoom: string | null; me: number }>();
defineEmits<{ error: [err: unknown] }>();

const members = computed(() =>
    props.activeRoom ? onlineState.rooms[props.activeRoom] : undefined,
);
const others = computed(() =>
    [...onlineUsers.values()]
        .map((member) => ({
            id: Number(member.id),
            name: member.name ?? `User ${String(member.id)}`,
        }))
        .filter((person) => person.id !== props.me)
        .sort((a, b) => a.name.localeCompare(b.name)),
);

// An invite is over once the invitee is in the room
watch(
    members,
    (ids) => {
        if (props.activeRoom && ids) {
            ids.forEach((id) => forget(inviteKey(props.activeRoom!, id)));
        }
    },
    { immediate: true },
);

const status = computed(() => {
    const last = invite.lastInvite;

    return last &&
        last.room === props.activeRoom &&
        invite.invited.includes(last.key)
        ? invitedText(last.name, last.room)
        : '';
});
</script>

<template>
    <section
        v-if="onlineState.seen"
        data-testid="online-panel"
        aria-labelledby="online-heading"
        class="space-y-2 rounded-md border p-3 text-sm"
    >
        <h2 id="online-heading" class="font-semibold">Online</h2>
        <ul
            data-testid="online-list"
            class="max-h-40 overflow-y-auto lg:max-h-96"
        >
            <li
                v-for="person in others"
                :key="person.id"
                data-testid="online-user"
                :data-user-id="person.id"
                class="flex items-center gap-2 py-1"
            >
                <span>{{ person.name }}</span>
                <span
                    v-if="activeRoom && members?.includes(person.id)"
                    data-testid="in-room"
                    class="text-muted-foreground"
                >
                    in {{ activeRoom }}
                </span>
                <InviteButton
                    v-else-if="activeRoom && members"
                    :user-id="person.id"
                    :name="person.name"
                    :room="activeRoom"
                    :invited="
                        invite.invited.includes(
                            inviteKey(activeRoom, person.id),
                        )
                    "
                    @error="$emit('error', $event)"
                />
            </li>
        </ul>
        <p
            v-if="!others.length || !activeRoom"
            data-testid="invite-hint"
            class="text-muted-foreground"
        >
            {{ others.length ? TEXT.inviteHint : TEXT.nobodyOnline }}
        </p>
        <p
            data-testid="invite-status"
            role="status"
            aria-live="polite"
            class="text-muted-foreground"
        >
            {{ status }}
        </p>
    </section>
</template>
