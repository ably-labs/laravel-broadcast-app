<script lang="ts">
    import { useEchoPublic } from '@ably/laravel-echo-svelte';
    import { useHttp } from '@inertiajs/svelte';
    import { onMount, tick } from 'svelte';
    import MessageList from '@/components/chat/MessageList.svelte';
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

    let {
        id,
        name,
        active,
        onleave,
        onerror,
        onalert,
    }: {
        id: number;
        name: string;
        active: boolean;
        onleave: (id: number) => void;
        onerror: (id: number, err: unknown) => void;
        onalert: (text: string) => void;
    } = $props();

    const room = $state(newRoomState());
    let pane = $state<HTMLElement>();
    let list = $state<ReturnType<typeof MessageList>>();

    // The room name is fixed for this component: a new join mounts a new one
    const pub = useEchoPublic<{ message?: unknown }, 'ably'>(
        () => name,
        PUBLIC_EVENT,
        (data) => addBroadcast(room, data?.message),
    );

    // One request helper per room, so each tab keeps its own draft
    const http = useHttp(() => ({ channelName: name, message: '' }));

    // Client only: during server rendering the rune subscribes to nothing and channel() is null.
    // On the client it subscribed during component setup, so channel() is set here, before any attach
    // result arrives.
    onMount(() => {
        pub.channel()
            .subscribed(() => addStatus(room, `Subscribed to public room ${name}`))
            .listenToAll(logEvent)
            .error((err: unknown) => onerror(id, err));
    });

    // Switching to this tab: keep the newest line in view and focus the input
    $effect(() => {
        if (active) {
            void tick().then(() => {
                list?.scrollToBottom();
                pane?.querySelector<HTMLInputElement>(
                    '[data-testid=message-input]',
                )?.focus();
            });
        }
    });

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
            onalert(TEXT.sendError);
        }
    }

    function onkeydown(event: KeyboardEvent): void {
        if (event.key === 'Enter') {
            void broadcast();
        }
    }

    function leave(): void {
        pub.leaveChannel();
        onleave(id);
    }
</script>

<div
    bind:this={pane}
    role="tabpanel"
    data-testid="pane"
    data-type="public"
    data-room={name}
    hidden={!active}
    class="mt-3 space-y-2"
>
    <MessageList bind:this={list} messages={room.messages} />
    <Input
        bind:value={http.message}
        data-testid="message-input"
        placeholder="Message..."
        autocomplete="off"
        {onkeydown}
    />
    <div class="flex justify-between gap-2">
        <Button
            type="button"
            data-testid="send"
            onclick={() => void broadcast()}
        >
            Broadcast message
        </Button>
        <Button
            type="button"
            variant="secondary"
            data-testid="leave"
            onclick={leave}
        >
            Leave room
        </Button>
    </div>
</div>
