<script lang="ts">
    import { tick } from 'svelte';
    import type { ChatMessage } from '@/lib/chat';

    // One room's lines: "[time] " then an italic status, "<b>user</b>: text", "<b>You</b>: text (sent to others
    // via server)" in gray, or a bold broadcast.
    // User text is rendered as text, never as HTML.

    let { messages }: { messages: ChatMessage[] } = $props();

    let list = $state<HTMLElement>();

    export function scrollToBottom(): void {
        if (list) {
            list.scrollTop = list.scrollHeight;
        }
    }

    // Keep the newest line in view
    $effect(() => {
        if (messages.length > 0) {
            void tick().then(scrollToBottom);
        }
    });
</script>

<div
    bind:this={list}
    class="h-72 overflow-y-auto rounded-md border border-sidebar-border/70 p-2 text-sm dark:border-sidebar-border"
>
    {#each messages as line (line.id)}
        <div
            data-testid="message"
            data-kind={line.kind}
            class={line.kind === 'sent' ? 'text-muted-foreground' : undefined}
        >
            <span data-testid="message-time" class="text-muted-foreground"
                >[{line.time}]</span
            >{' '}{#if line.kind === 'status'}<i>{line.text}</i
                >{:else if line.kind === 'user'}<b>{line.user}</b>:
                {line.text}{:else if line.kind === 'sent'}<b>You</b>: {line.text}
                <i>(sent to others via server)</i>{:else}<b>{line.text}</b>{/if}
        </div>
    {/each}
</div>
