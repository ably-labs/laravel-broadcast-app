<script lang="ts">
    import { usePresenceChannel } from '@ably/laravel-echo-svelte';
    import { onDestroy, onMount } from 'svelte';
    import {
        ONLINE_ROOM,
        addMember,
        memberCount,
        membersOf,
        removeMember,
    } from '@/lib/chat';
    import type { Member } from '@/lib/chat';
    import { onlineState } from '@/lib/online.svelte';

    // Signed-in users stay in the room-online presence channel while the app layout is mounted: the
    // "Online: N" count. Logging out leaves it, because the logout lands on the Welcome page, which has
    // no app layout.

    const presence = usePresenceChannel<'ably'>(ONLINE_ROOM);

    // The member set: here() replaces it, joining() adds to it, leaving() removes from it. It is shared with the
    // Online list, and this component is the only subscriber to the channel. null until the first presence event.
    const count = $derived(
        onlineState.users ? String(memberCount(onlineState.users)) : '–',
    );

    // Client only: during server rendering the rune subscribes to nothing and channel() is null.
    // On the client it subscribed during component setup, so channel() is set here.
    onMount(() => {
        presence
            .channel()
            .here((members: Member[], err?: unknown) => {
                if (err) {
                    return console.error(err);
                }
                onlineState.users = membersOf(members);
            })
            .joining((member: Member) => {
                onlineState.users ??= {};
                addMember(onlineState.users, member);
            })
            .leaving((member: Member) => {
                onlineState.users ??= {};
                removeMember(onlineState.users, member);
            })
            .error((err: unknown) => console.error(err));
    });

    onDestroy(() => {
        onlineState.users = null;
    });
</script>

<span class="text-sm">
    Online: <span data-testid="online-count">{count}</span>
</span>
