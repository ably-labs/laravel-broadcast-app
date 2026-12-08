import { useEffect, useRef } from 'react';
import type { ChatMessage } from '@/lib/chat';

/** Appends a message line (the reducer for a room's messages). */
export function appendMessage(
    messages: ChatMessage[],
    message: ChatMessage,
): ChatMessage[] {
    return [...messages, message];
}

/**
 * A room's lines: "[time] " then an italic status, "<b>user</b>: text", "<b>You</b>: text (sent to others
 * via server)" in gray, or a bold broadcast.
 * User text is rendered as text, never as HTML.
 */
export function MessageList({
    messages,
    active,
}: {
    messages: ChatMessage[];
    active: boolean;
}) {
    const listRef = useRef<HTMLDivElement>(null);

    // Keep the list scrolled to the bottom: on new lines, and when its tab becomes active
    useEffect(() => {
        const list = listRef.current;
        if (list && active) {
            list.scrollTop = list.scrollHeight;
        }
    }, [messages, active]);

    return (
        <div
            ref={listRef}
            className="h-72 overflow-y-auto rounded-md border p-2 text-sm"
        >
            {messages.map((message) => (
                <div
                    key={message.id}
                    data-testid="message"
                    data-kind={message.kind}
                    className={
                        message.kind === 'sent'
                            ? 'text-muted-foreground'
                            : undefined
                    }
                >
                    <span
                        data-testid="message-time"
                        className="text-muted-foreground"
                    >
                        [{message.time}]
                    </span>{' '}
                    {message.kind === 'status' && <i>{message.text}</i>}
                    {message.kind === 'user' && (
                        <>
                            <b>{message.user}</b>: {message.text}
                        </>
                    )}
                    {message.kind === 'sent' && (
                        <>
                            <b>You</b>: {message.text}{' '}
                            <i>(sent to others via server)</i>
                        </>
                    )}
                    {message.kind === 'broadcast' && <b>{message.text}</b>}
                </div>
            ))}
        </div>
    );
}
