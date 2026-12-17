<script lang="ts">
    import {
        echo,
        useEcho,
        usePresenceChannel,
        useSocketId,
    } from '@ably/laravel-echo-svelte';
    import { useHttp } from '@inertiajs/svelte';
    import { onDestroy, onMount, tick } from 'svelte';
    import MessageList from '@/components/chat/MessageList.svelte';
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
        memberCount,
        memberJoined,
        memberLeft,
        newRoomState,
        setMembers,
        throttle,
        typingText,
    } from '@/lib/chat';
    import type { Member, Whisper } from '@/lib/chat';
    import { setRoomMembers } from '@/lib/online.svelte';
    import { privateEvent } from '@/routes';

    // One joined private room: two Echo channels of the same name. The private channel carries
    // PrivateMessageEvent and the client events (whispers); the presence channel gives the member list.

    let {
        id,
        name,
        me,
        meId,
        active,
        onleave,
        onerror,
        onalert,
    }: {
        id: number;
        name: string;
        me: string;
        meId: number;
        active: boolean;
        onleave: (id: number) => void;
        onerror: (id: number, err: unknown) => void;
        onalert: (text: string) => void;
    } = $props();

    const room = $state(newRoomState());
    let draft = $state('');
    // "Send via server (to others)": off by default and not remembered, like the draft
    let viaServer = $state(false);
    const socketId = useSocketId();
    // The JSON body for POST /api/private-event (sent with the X-XSRF-TOKEN header)
    const http = useHttp(() => ({
        channelName: name,
        message: '',
        to_others: true,
    }));
    let pane = $state<HTMLElement>();
    let list = $state<ReturnType<typeof MessageList>>();

    // A plain object, not reactive state: it only reports the names through its callback
    const typing = new TypingTracker((names) => {
        room.typingNames = names;
    });

    // The room name is fixed for this component: a new join mounts a new one
    const priv = useEcho<{ message?: unknown }, 'ably'>(
        () => name,
        PRIVATE_EVENT,
        (data) => addBroadcast(room, data?.message),
    );
    const pres = usePresenceChannel<'ably'>(() => name);

    const count = $derived(
        room.members ? String(memberCount(room.members)) : '–',
    );
    const memberNames = $derived(
        Object.values(room.members ?? {}).map(
            (member) => member?.name ?? String(member?.id),
        ),
    );

    const onMessage = (data: Whisper) => addUser(room, data?.user, data?.message);
    const onTyping = (data: Whisper) => {
        if (data?.user && data.id !== meId) {
            typing.seen(data.user);
        }
    };

    // Client only: during server rendering the runes subscribe to nothing and channel() is null.
    // On the client they subscribed during component setup, so channel() is set here, before any attach
    // result arrives. Presence callbacks can't be removed, so they are registered once per channel object.
    onMount(() => {
        const channel = priv.channel();
        channel
            .subscribed(() => addStatus(room, `Subscribed to private room ${name}`))
            .listenToAll(logEvent)
            .listenForWhisper(WHISPER_MESSAGE, onMessage)
            .listenForWhisper(WHISPER_TYPING, onTyping)
            .error((err: unknown) => onerror(id, err));

        pres.channel()
            .here((members: Member[], err?: unknown) =>
                err ? console.error(err) : setMembers(room, members),
            )
            .joining((member: Member) => memberJoined(room, member))
            .leaving((member: Member) => memberLeft(room, member))
            .listenToAll(logEvent)
            .error((err: unknown) => console.error(err));

        return () => {
            channel.stopListeningForWhisper(WHISPER_MESSAGE, onMessage);
            channel.stopListeningForWhisper(WHISPER_TYPING, onTyping);
            typing.dispose();
        };
    });

    // Share the members with the Online list, which marks who is in the room already
    $effect(() => {
        setRoomMembers(
            name,
            room.members ? Object.keys(room.members).map(Number) : null,
        );
    });
    onDestroy(() => setRoomMembers(name, null));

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

    const sendTyping = throttle(() =>
        priv.channel().whisper(WHISPER_TYPING, { user: me, id: meId }),
    );

    function onkeydown(event: KeyboardEvent): void {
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
            if (draft.trim() === text) {
                draft = '';
            }
            addSent(room, text);
        } catch (err) {
            console.error(err);
            onalert(TEXT.sendError);
        }
    }

    // Whether Send has to wait for the connection's socket id
    const waiting = $derived(viaServer && !socketId());

    /** Send a client event to the other members; the sender shows its own line unless Echo echoes it back. */
    function send(): void {
        const text = draft.trim();
        const id = socketId();
        if (!text || waiting) {
            return;
        }

        if (viaServer && id) {
            void sendViaServer(text, id);

            return;
        }

        draft = '';

        priv.channel().whisper(
            WHISPER_MESSAGE,
            { user: me, message: text },
            (err: unknown) => {
                if (err) {
                    console.error(err);
                    onalert(TEXT.sendError);
                } else if (!echo<'ably'>().options.echoMessages) {
                    addUser(room, me, text);
                }
            },
        );
    }

    /** Leave only this tab's two channels (never leave(), which would also drop a public room of the same name). */
    function leave(): void {
        priv.leaveChannel();
        pres.leaveChannel();
        onleave(id);
    }
</script>

<div
    bind:this={pane}
    role="tabpanel"
    data-testid="pane"
    data-type="private"
    data-room={name}
    hidden={!active}
    class="mt-3 space-y-2"
>
    <MessageList bind:this={list} messages={room.messages} />
    <div data-testid="typing" class="h-5 text-sm text-muted-foreground">
        {typingText(room.typingNames)}
    </div>
    <div class="text-sm">
        Members in chat: <span data-testid="member-count">{count}</span>
    </div>
    <ul
        data-testid="member-list"
        class="flex flex-wrap gap-2 text-sm text-muted-foreground"
    >
        {#each memberNames as memberName, index (index)}
            <li>{memberName}</li>
        {/each}
    </ul>
    <Input
        data-testid="client-name"
        value={me}
        placeholder="Client name..."
        readonly
        class="bg-muted"
    />
    <Input
        bind:value={draft}
        data-testid="message-input"
        placeholder="Message..."
        autocomplete="off"
        {onkeydown}
    />
    <div class="flex flex-wrap items-center gap-x-3 gap-y-1">
        <Label
            title="Posts the message to /api/private-event with this connection's socket id, and Laravel broadcasts it to the other members."
            class="flex items-center gap-2"
        >
            <Checkbox bind:checked={viaServer} data-testid="send-via-server" />
            Send via server (to others)
        </Label>
        {#if waiting}
            <span data-testid="send-hint" class="text-sm text-muted-foreground">
                Waiting for the connection...
            </span>
        {/if}
    </div>
    <div class="flex justify-between gap-2">
        <Button
            type="button"
            data-testid="send"
            onclick={send}
            disabled={waiting}
        >
            Send client message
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
