<script lang="ts">
    import { useEchoPresence } from '@ably/laravel-echo-svelte';
    import { onMount } from 'svelte';
    import {
        ONLINE_ROOM,
        addMember,
        memberCount,
        membersOf,
        removeMember,
    } from '@/lib/chat';
    import type { Member, Members } from '@/lib/chat';

    // Signed-in users stay in the room-online presence channel while the app layout is mounted: the
    // "Online: N" count. Logging out leaves it, because the logout lands on the Welcome page, which has
    // no app layout.

    const presence = useEchoPresence<unknown, 'ably'>(ONLINE_ROOM);

    // The member set: here() replaces it, joining() adds to it, leaving() removes from it.
    // null until the first presence event.
    let online = $state<Members | null>(null);

    const count = $derived(online ? String(memberCount(online)) : '–');

    // Client only: during server rendering the rune subscribes to nothing and channel() is null.
    // On the client it subscribed during component setup, so channel() is set here.
    onMount(() => {
        presence
            .channel()
            .here((members: Member[], err?: unknown) => {
                if (err) {
                    return console.error(err);
                }
                online = membersOf(members);
            })
            .joining((member: Member) => {
                online ??= {};
                addMember(online, member);
            })
            .leaving((member: Member) => {
                online ??= {};
                removeMember(online, member);
            })
            .error((err: unknown) => console.error(err));
    });
</script>

<span class="text-sm">
    Online: <span data-testid="online-count">{count}</span>
</span>
