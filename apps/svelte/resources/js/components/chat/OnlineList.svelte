<script lang="ts">
    import InviteButton from '@/components/chat/InviteButton.svelte';
    import { TEXT, invitedText } from '@/lib/chat';
    import { forget, invite, inviteKey } from '@/lib/invite.svelte';
    import { onlineState } from '@/lib/online.svelte';

    // Who is online (everyone but the signed-in user), with an Invite button for each person who is not in the
    // active private room. "Not in the room" is decided here, from the room's members: the server cannot see presence.
    // - no private room active: names only, and a hint
    // - the active room's members not synced yet: names only

    let {
        activeRoom,
        me,
        onerror,
    }: {
        activeRoom: string | null;
        me: number;
        onerror: (err: unknown) => void;
    } = $props();

    const members = $derived(activeRoom ? onlineState.rooms[activeRoom] : undefined);
    const others = $derived(
        Object.values(onlineState.users ?? {})
            .map((member) => ({
                id: Number(member.id),
                name: member.name ?? `User ${String(member.id)}`,
            }))
            .filter((person) => person.id !== me)
            .sort((a, b) => a.name.localeCompare(b.name)),
    );

    // An invite is over once the invitee is in the room
    $effect(() => {
        if (activeRoom && members) {
            members.forEach((id) => forget(inviteKey(activeRoom, id)));
        }
    });

    const status = $derived(
        invite.lastInvite &&
            invite.lastInvite.room === activeRoom &&
            invite.invited.includes(invite.lastInvite.key)
            ? invitedText(invite.lastInvite.name, invite.lastInvite.room)
            : '',
    );
</script>

{#if onlineState.users}
    <section
        data-testid="online-panel"
        aria-labelledby="online-heading"
        class="space-y-2 rounded-md border p-3 text-sm"
    >
        <h2 id="online-heading" class="font-semibold">Online</h2>
        <ul data-testid="online-list" class="max-h-40 overflow-y-auto lg:max-h-96">
            {#each others as person (person.id)}
                <li
                    data-testid="online-user"
                    data-user-id={person.id}
                    class="flex items-center gap-2 py-1"
                >
                    <span>{person.name}</span>
                    {#if activeRoom && members?.includes(person.id)}
                        <span data-testid="in-room" class="text-muted-foreground">
                            in {activeRoom}
                        </span>
                    {:else if activeRoom && members}
                        <InviteButton
                            userId={person.id}
                            name={person.name}
                            room={activeRoom}
                            invited={invite.invited.includes(inviteKey(activeRoom, person.id))}
                            {onerror}
                        />
                    {/if}
                </li>
            {/each}
        </ul>
        {#if !others.length || !activeRoom}
            <p data-testid="invite-hint" class="text-muted-foreground">
                {others.length ? TEXT.inviteHint : TEXT.nobodyOnline}
            </p>
        {/if}
        <p
            data-testid="invite-status"
            role="status"
            aria-live="polite"
            class="text-muted-foreground"
        >
            {status}
        </p>
    </section>
{/if}
