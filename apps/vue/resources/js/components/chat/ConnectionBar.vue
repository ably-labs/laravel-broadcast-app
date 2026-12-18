<script setup lang="ts">
import { echo, useConnectionStatus, useSocketId } from '@ably/laravel-echo-vue';
import { onMounted, onUnmounted } from 'vue';

// The connection status and socket id: one bar per page (the app layout, or the Welcome page).
// Renders after mount only (WhenMounted in the app layout and on Welcome): Echo is not configured on the server.

const status = useConnectionStatus();
const socketId = useSocketId();

type StateChange = {
    current: string;
    reason?: { code?: number } | null;
};

// Log the raw Ably connection's state changes, including token expiry (40142)
const logConnection = (stateChange: StateChange) => {
    console.log('LOGGER:: Connection event :: ', stateChange);
    if (
        stateChange.current === 'disconnected' &&
        stateChange.reason?.code === 40142
    ) {
        console.log(
            'LOGGER:: Connection token expired https://help.ably.io/error/40142',
        );
    }
};

// Client only (mount hooks don't run during server rendering)
onMounted(() => echo<'ably'>().connector.ably.connection.on(logConnection));
onUnmounted(() => echo<'ably'>().connector.ably.connection.off(logConnection));
</script>

<template>
    <div class="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
        <span data-testid="frontend-name">(vue)</span>
        <span
            >Status:
            <span data-testid="connection-status">{{ status }}</span></span
        >
        <span class="min-w-0 break-all"
            >Socket:
            <code data-testid="socket-id">{{ socketId ?? '—' }}</code></span
        >
    </div>
</template>
