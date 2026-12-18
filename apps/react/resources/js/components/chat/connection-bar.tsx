import {
    echo,
    useConnectionStatus,
    useSocketId,
} from '@ably/laravel-echo-react';
import { useEffect } from 'react';

type ConnectionChange = { current: string; reason?: { code?: number } | null };

/** The live connection status and socket id. Exactly one per page: the app layout or the Welcome page renders it. */
export function ConnectionBar() {
    // Renders after mount only (WhenMounted in the app layout and on Welcome): Echo is not configured on the server
    const status = useConnectionStatus();
    const socketId = useSocketId();

    // Log the raw Ably connection's state changes, including token expiry (40142). Effects only run in the browser.
    useEffect(() => {
        const connection = echo<'ably'>().connector.ably.connection;
        const listener = (change: ConnectionChange) => {
            console.log('LOGGER:: Connection event :: ', change);
            if (
                change.current === 'disconnected' &&
                change.reason?.code === 40142
            ) {
                console.log(
                    'LOGGER:: Connection token expired https://help.ably.io/error/40142',
                );
            }
        };
        connection.on(listener);

        return () => connection.off(listener);
    }, []);

    return (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
            <span data-testid="frontend-name">(react)</span>
            <span>
                Status: <span data-testid="connection-status">{status}</span>
            </span>
            <span className="min-w-0 break-all">
                Socket: <code data-testid="socket-id">{socketId ?? '—'}</code>
            </span>
        </div>
    );
}
