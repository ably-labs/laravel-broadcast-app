<script lang="ts">
    import { page, router } from '@inertiajs/svelte';
    import { untrack } from 'svelte';
    import ChatDialog from '@/components/chat/ChatDialog.svelte';
    import OnlineList from '@/components/chat/OnlineList.svelte';
    import PrivateRoom from '@/components/chat/PrivateRoom.svelte';
    import PublicRoom from '@/components/chat/PublicRoom.svelte';
    import { Button } from '@/components/ui/button';
    import {
        RESERVED_ROOMS,
        TEXT,
        errorStatus,
        findRoom,
        removeRoom,
    } from '@/lib/chat';
    import type { RoomRef, RoomType } from '@/lib/chat';
    import { invite, takeJoin } from '@/lib/invite.svelte';
    import { toUrl } from '@/lib/utils';
    import { dashboard, register } from '@/routes';

    // The chat: "public" mode (the Welcome page) has public rooms only; "full" mode (the dashboard) adds
    // private rooms for the signed-in user. Each open room is one tab and one mounted component; inactive
    // panes stay mounted and hidden (never {#if}), so their channels, messages and drafts are kept.

    let { mode }: { mode: 'public' | 'full' } = $props();

    // The kit types auth.user as always set, but it is null for guests
    const user = $derived(page.props.auth.user ?? null);

    let rooms = $state<RoomRef[]>([]);
    let activeId = $state<number | null>(null);
    let dialog = $state<ReturnType<typeof ChatDialog>>();
    let nextRoomId = 1;

    function open(type: RoomType, name: string): void {
        const existing = findRoom(rooms, type, name);
        if (existing) {
            activeId = existing.id;

            return;
        }

        const room = { id: nextRoomId++, name, type };
        rooms = [...rooms, room];
        activeId = room.id;
    }

    function remove(id: number): boolean {
        const exists = rooms.some((room) => room.id === id);
        const next = removeRoom(rooms, id, activeId);
        rooms = next.rooms;
        activeId = next.activeId;

        return exists;
    }

    async function joinPublic(): Promise<void> {
        const name = await dialog?.prompt(TEXT.publicPrompt);
        if (name) {
            open('public', name);
        }
    }

    async function joinPrivate(): Promise<void> {
        if (!user) {
            const confirmed = await dialog?.confirm(
                TEXT.guest,
                TEXT.guestConfirm,
                TEXT.guestCancel,
            );
            if (confirmed) {
                router.visit(toUrl(register()));
            }

            return;
        }

        // Private rooms live on the dashboard, inside the signed-in layout
        if (mode === 'public') {
            router.visit(toUrl(dashboard()));

            return;
        }

        const name = await dialog?.prompt(TEXT.privatePrompt);
        if (!name) {
            return;
        }

        if (RESERVED_ROOMS.includes(name)) {
            await dialog?.alert(TEXT.private403);

            return;
        }

        open('private', name);
    }

    /** Leaving a room: the room component has left its channels; remove its tab. */
    function onleave(id: number): void {
        remove(id);
    }

    /** A channel error: remove the room (its component is destroyed and leaves the channels), then say why. */
    function onerror(id: number, type: RoomType, err: unknown): void {
        console.error(err);
        if (!remove(id)) {
            return;
        }

        if (type === 'public') {
            void dialog?.alert(
                errorStatus(err) === 401 ? TEXT.public401 : TEXT.publicError,
            );
        } else {
            void dialog?.alert(
                errorStatus(err) === 403 ? TEXT.private403 : TEXT.privateError,
            );
        }
    }

    function onalert(text: string): void {
        void dialog?.alert(text);
    }

    function oninviteerror(err: unknown): void {
        console.error(err);
        onalert(TEXT.inviteError);
    }

    // The Online list offers invites to the active room when it is private
    const activePrivate = $derived(
        rooms.find((room) => room.id === activeId && room.type === 'private')?.name ?? null,
    );

    // A toast's Join from another page asks for its room to open here
    $effect(() => {
        if (invite.pendingJoin && mode === 'full' && user) {
            const name = takeJoin();
            if (name) {
                untrack(() => open('private', name));
            }
        }
    });
</script>

<div class={mode === 'full' && user ? 'lg:flex lg:gap-6' : undefined}>
    <div data-testid="chat" data-mode={mode} class="min-w-0 flex-1">
        <div class="flex flex-wrap gap-2">
            <Button
                type="button"
                data-testid="join-public"
                onclick={() => void joinPublic()}
            >
                Join public room
            </Button>
            <Button
                type="button"
                data-testid="join-private"
                onclick={() => void joinPrivate()}
            >
                Join private room
            </Button>
        </div>

        <div role="tablist" class="mt-4 flex flex-wrap gap-1 border-b">
            {#each rooms as room (room.id)}
                <button
                    type="button"
                    role="tab"
                    data-testid="tab"
                    data-type={room.type}
                    data-room={room.name}
                    aria-selected={room.id === activeId ? 'true' : 'false'}
                    class="-mb-px rounded-t-md border border-transparent px-3 py-2 text-sm hover:bg-accent aria-selected:border-border aria-selected:border-b-background aria-selected:bg-background aria-selected:font-semibold"
                    onclick={() => (activeId = room.id)}
                >
                    {room.name} ({room.type})
                </button>
            {/each}
        </div>

        {#each rooms as room (room.id)}
            {#if room.type === 'public'}
                <PublicRoom
                    id={room.id}
                    name={room.name}
                    active={room.id === activeId}
                    {onleave}
                    onerror={(id, err) => onerror(id, 'public', err)}
                    {onalert}
                />
            {:else if user && mode === 'full'}
                <PrivateRoom
                    id={room.id}
                    name={room.name}
                    me={user.name}
                    meId={user.id}
                    active={room.id === activeId}
                    {onleave}
                    onerror={(id, err) => onerror(id, 'private', err)}
                    {onalert}
                />
            {/if}
        {/each}

        <ChatDialog bind:this={dialog} />
    </div>
    {#if mode === 'full' && user}
        <aside class="mt-3 shrink-0 lg:mt-0 lg:w-64">
            <OnlineList activeRoom={activePrivate} me={user.id} onerror={oninviteerror} />
        </aside>
    {/if}
</div>
