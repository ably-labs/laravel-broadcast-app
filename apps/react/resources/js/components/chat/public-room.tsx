import { useEchoPublic } from '@ably/laravel-echo-react';
import { useHttp } from '@inertiajs/react';
import { useEffect, useReducer, useRef } from 'react';
import { MessageList, appendMessage } from '@/components/chat/message-list';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { PUBLIC_EVENT, chatMessage, logEvent } from '@/lib/chat';
import type { RoomRef } from '@/lib/chat';
import { publicEvent } from '@/routes';

export type RoomProps = {
    room: RoomRef;
    active: boolean;
    onLeave: (room: RoomRef) => void;
    onError: (room: RoomRef, err: unknown) => void;
    onSendError: (err: unknown) => void;
};

/** A public room: one public channel. Messages are broadcast through Laravel and come back as PublicMessageEvent. */
export function PublicRoom({
    room,
    active,
    onLeave,
    onError,
    onSendError,
}: RoomProps) {
    const [messages, addMessage] = useReducer(appendMessage, []);
    const inputRef = useRef<HTMLInputElement>(null);
    // The input's draft, and the JSON body for POST /api/public-event (sent with the X-XSRF-TOKEN header)
    const http = useHttp({ channelName: room.name, message: '' });
    const channel = useEchoPublic<{ message?: unknown }, 'ably'>(
        room.name,
        PUBLIC_EVENT,
        (data) => addMessage(chatMessage('broadcast', data?.message)),
    );

    // Declared after the hook, so the hook's effect has already subscribed and channel() is set
    useEffect(() => {
        const publicChannel = channel.channel();
        if (!publicChannel) {
            return;
        }

        let closed = false;
        publicChannel
            .subscribed(() => {
                if (!closed) {
                    addMessage(
                        chatMessage(
                            'status',
                            `Subscribed to public room ${room.name}`,
                        ),
                    );
                }
            })
            .listenToAll(logEvent)
            .error((err: unknown) => {
                if (!closed) {
                    closed = true;
                    onError(room, err);
                }
            });

        return () => {
            closed = true;
        };
    }, [channel, room, onError]);

    useEffect(() => {
        if (active) {
            inputRef.current?.focus();
        }
    }, [active]);

    // Every subscriber, the sender included, gets the PublicMessageEvent
    const send = () => {
        const text = http.data.message.trim();
        if (!text) {
            return;
        }

        http.transform((data) => ({ ...data, message: text }));
        http.setData('message', '');
        http.submit(publicEvent()).catch(onSendError);
    };

    // Leave only this room's public channel
    const leave = () => {
        channel.leaveChannel();
        onLeave(room);
    };

    return (
        <div
            role="tabpanel"
            data-testid="pane"
            data-type="public"
            data-room={room.name}
            hidden={!active}
            className="space-y-2"
        >
            <MessageList messages={messages} active={active} />
            <Input
                ref={inputRef}
                data-testid="message-input"
                placeholder="Message..."
                autoComplete="off"
                value={http.data.message}
                onChange={(event) =>
                    http.setData('message', event.target.value)
                }
                onKeyDown={(event) => {
                    if (event.key === 'Enter') {
                        send();
                    }
                }}
            />
            <div className="flex justify-between gap-2">
                <Button type="button" data-testid="send" onClick={send}>
                    Broadcast message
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
