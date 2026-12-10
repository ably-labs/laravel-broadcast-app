import {
    echo,
    useEcho,
    usePresenceChannel,
    useSocketId,
} from '@ably/laravel-echo-react';
import { useHttp } from '@inertiajs/react';
import { useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { MessageList, appendMessage } from '@/components/chat/message-list';
import type { RoomProps } from '@/components/chat/public-room';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
    PRIVATE_EVENT,
    TypingTracker,
    WHISPER_MESSAGE,
    WHISPER_TYPING,
    chatMessage,
    logEvent,
    memberName,
    membersReducer,
    throttle,
    typingText,
} from '@/lib/chat';
import type { Member } from '@/lib/chat';
import { setRoomMembers } from '@/lib/online';
import { privateEvent } from '@/routes';

type Whisper = { user?: string; id?: number; message?: unknown };

/**
 * A private room: a private channel for events and client events (whispers), and a presence channel of the same
 * name for the member list.
 */
export function PrivateRoom({
    room,
    user,
    active,
    onLeave,
    onError,
    onSendError,
}: RoomProps & { user: { id: number; name: string } }) {
    const [messages, addMessage] = useReducer(appendMessage, []);
    const [members, updateMembers] = useReducer(membersReducer, null);
    const [typingNames, setTypingNames] = useState<string[]>([]);
    const [typing] = useState(() => new TypingTracker(setTypingNames));
    const [draft, setDraft] = useState('');
    // "Send via server (to others)": off by default and not remembered, like the draft
    const [viaServer, setViaServer] = useState(false);
    const socketId = useSocketId();
    // The JSON body for POST /api/private-event (sent with the X-XSRF-TOKEN header)
    const http = useHttp({
        channelName: room.name,
        message: '',
        to_others: true,
    });
    const inputRef = useRef<HTMLInputElement>(null);
    const channel = useEcho<{ message?: unknown }, 'ably'>(
        room.name,
        PRIVATE_EVENT,
        (data) => addMessage(chatMessage('broadcast', data?.message)),
    );
    const presence = usePresenceChannel<'ably'>(room.name);

    // Declared after the hooks, so their effects have already subscribed and channel() is set
    useEffect(() => {
        const privateChannel = channel.channel();
        const presenceChannel = presence.channel();
        if (!privateChannel || !presenceChannel) {
            return;
        }

        let closed = false;
        const status = (text: string) => {
            if (!closed) {
                addMessage(chatMessage('status', text));
            }
        };
        const onMessage = (data: Whisper) => {
            addMessage(chatMessage('user', data?.message, data?.user));
        };
        const onTyping = (data: Whisper) => {
            if (data?.user && data.id !== user.id) {
                typing.seen(data.user);
            }
        };

        privateChannel
            .subscribed(() => status(`Subscribed to private room ${room.name}`))
            .listenToAll(logEvent)
            .listenForWhisper(WHISPER_MESSAGE, onMessage)
            .listenForWhisper(WHISPER_TYPING, onTyping)
            .error((err: unknown) => {
                if (!closed) {
                    closed = true;
                    onError(room, err);
                }
            });

        // The member set: here() replaces it, joining() adds to it, leaving() removes from it
        presenceChannel
            .here((list: Member[], err?: unknown) => {
                if (err) {
                    console.error(err);

                    return;
                }
                if (closed) {
                    return;
                }
                updateMembers({ type: 'here', members: list });
                const count = new Set(list.map((member) => member?.id)).size;
                status(
                    count <= 1
                        ? 'There are no other users in this room'
                        : `There are ${count} users in this room`,
                );
            })
            .joining((member: Member) => {
                if (!closed) {
                    updateMembers({ type: 'joining', member });
                    status(`${memberName(member)} joined the room`);
                }
            })
            .leaving((member: Member) => {
                if (!closed) {
                    updateMembers({ type: 'leaving', member });
                    status(`${memberName(member)} left the room`);
                }
            })
            .listenToAll(logEvent)
            .error((err: unknown) => console.error(err));

        return () => {
            closed = true;
            privateChannel.stopListeningForWhisper(WHISPER_MESSAGE, onMessage);
            privateChannel.stopListeningForWhisper(WHISPER_TYPING, onTyping);
            typing.dispose();
        };
    }, [channel, presence, room, typing, onError, user.id]);

    // Share the members with the Online list, which marks who is in the room already
    useEffect(() => {
        setRoomMembers(room.name, members);
    }, [room.name, members]);
    useEffect(() => () => setRoomMembers(room.name, null), [room.name]);

    useEffect(() => {
        if (active) {
            inputRef.current?.focus();
        }
    }, [active]);

    const sendTyping = useMemo(
        () =>
            throttle(() => {
                channel.channel()?.whisper(WHISPER_TYPING, {
                    user: user.name,
                    id: user.id,
                });
            }),
        [channel, user.name, user.id],
    );

    // Laravel broadcasts to the other members only (toOthers, using the X-Socket-Id header), so the sender adds
    // its own line. The draft is cleared only once the server accepted the message.
    const sendViaServer = (text: string, id: string) => {
        http.transform((data) => ({ ...data, message: text }));
        http.submit(privateEvent(), { headers: { 'X-Socket-Id': id } })
            .then(() => {
                // Keep what the user typed meanwhile: clear the draft only if it is still the text that was sent
                setDraft((current) => (current.trim() === text ? '' : current));
                addMessage(chatMessage('sent', text));
            })
            .catch(onSendError);
    };

    // Whether Send has to wait for the connection's socket id
    const waiting = viaServer && !socketId;

    // A client event to the other members; the sender shows its own line unless Echo echoes it back
    const send = () => {
        const text = draft.trim();
        if (!text || waiting) {
            return;
        }

        if (viaServer && socketId) {
            sendViaServer(text, socketId);

            return;
        }

        setDraft('');
        channel
            .channel()
            ?.whisper(
                WHISPER_MESSAGE,
                { user: user.name, message: text },
                (err: unknown) => {
                    if (err) {
                        onSendError(err);
                    } else if (!echo<'ably'>().options.echoMessages) {
                        addMessage(chatMessage('user', text, user.name));
                    }
                },
            );
    };

    // Leave only this room's private and presence channels
    const leave = () => {
        channel.leaveChannel();
        presence.leaveChannel();
        onLeave(room);
    };

    return (
        <div
            role="tabpanel"
            data-testid="pane"
            data-type="private"
            data-room={room.name}
            hidden={!active}
            className="space-y-2"
        >
            <MessageList messages={messages} active={active} />
            <div
                data-testid="typing"
                className="h-5 text-sm text-muted-foreground"
            >
                {typingText(typingNames)}
            </div>
            <div className="text-sm">
                Members in chat:{' '}
                <span data-testid="member-count">
                    {members ? members.size : '–'}
                </span>
            </div>
            <ul
                data-testid="member-list"
                className="flex flex-wrap gap-2 text-sm text-muted-foreground"
            >
                {[...(members?.values() ?? [])].map((member) => (
                    <li key={String(member?.id)}>{memberName(member)}</li>
                ))}
            </ul>
            <Input
                data-testid="client-name"
                placeholder="Client name..."
                value={user.name}
                readOnly
            />
            <Input
                ref={inputRef}
                data-testid="message-input"
                placeholder="Message..."
                autoComplete="off"
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
                onKeyDown={(event) => {
                    if (event.key === 'Enter') {
                        send();
                    } else if (event.key.length === 1) {
                        sendTyping();
                    }
                }}
            />
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <Label
                    title="Posts the message to /api/private-event with this connection's socket id, and Laravel broadcasts it to the other members."
                    className="gap-2"
                >
                    <Checkbox
                        data-testid="send-via-server"
                        checked={viaServer}
                        onCheckedChange={(checked) =>
                            setViaServer(checked === true)
                        }
                    />
                    Send via server (to others)
                </Label>
                {waiting && (
                    <span
                        data-testid="send-hint"
                        className="text-sm text-muted-foreground"
                    >
                        Waiting for the connection...
                    </span>
                )}
            </div>
            <div className="flex justify-between gap-2">
                <Button
                    type="button"
                    data-testid="send"
                    onClick={send}
                    disabled={waiting}
                >
                    Send client message
                </Button>
                <Button
                    type="button"
                    variant="secondary"
                    data-testid="leave"
                    onClick={leave}
                >
                    Leave room
                </Button>
            </div>
        </div>
    );
}
