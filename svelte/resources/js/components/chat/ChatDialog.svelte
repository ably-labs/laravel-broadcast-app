<script lang="ts">
    import { tick } from 'svelte';
    import { Button } from '@/components/ui/button';
    import {
        Dialog,
        DialogContent,
        DialogFooter,
    } from '@/components/ui/dialog';
    import { Input } from '@/components/ui/input';

    // Prompt, alert and confirm for the chat, on the kit's dialog. One dialog at a time: a dialog requested
    // while another is open (for example a channel error during a prompt) is shown after the open one closes.

    type Options = {
        text: string;
        withInput?: boolean;
        confirmText?: string;
        cancelText?: string;
        withCancel?: boolean;
    };

    type Result = { confirmed: boolean; value: string };

    let open = $state(false);
    const view = $state({
        text: '',
        withInput: false,
        confirmText: 'OK',
        cancelText: 'Cancel',
        withCancel: true,
        value: '',
    });

    let form = $state<HTMLFormElement>();

    let resolveOpen: ((result: Result) => void) | null = null;
    let queue: Promise<unknown> = Promise.resolve();

    function show(options: Options): Promise<Result> {
        Object.assign(view, {
            text: options.text,
            withInput: options.withInput ?? false,
            confirmText: options.confirmText ?? 'OK',
            cancelText: options.cancelText ?? 'Cancel',
            withCancel: options.withCancel ?? true,
            value: '',
        });
        open = true;
        void tick().then(focusFirst);

        return new Promise((resolve) => {
            resolveOpen = resolve;
        });
    }

    function request(options: Options): Promise<Result> {
        const shown = queue.then(() => show(options));
        queue = shown.catch(() => {});

        return shown;
    }

    function close(confirmed: boolean): void {
        const resolve = resolveOpen;
        if (!resolve) {
            return;
        }

        resolveOpen = null;
        open = false;
        resolve({ confirmed, value: view.value });
    }

    function focusFirst(): void {
        form?.querySelector<HTMLElement>(
            view.withInput
                ? '[data-testid=dialog-input]'
                : '[data-testid=dialog-confirm]',
        )?.focus();
    }

    function onsubmit(event: SubmitEvent): void {
        event.preventDefault();
        close(true);
    }

    // Escape cancels the open dialog
    function onkeydown(event: KeyboardEvent): void {
        if (open && event.key === 'Escape') {
            close(false);
        }
    }

    /** Ask for a name: resolves the trimmed text, or null when it's blank or the dialog was cancelled. */
    export async function prompt(text: string): Promise<string | null> {
        const { confirmed, value } = await request({ text, withInput: true });
        const trimmed = value.trim();

        return confirmed && trimmed ? trimmed : null;
    }

    export async function alert(text: string): Promise<void> {
        await request({ text, withCancel: false });
    }

    export async function confirm(
        text: string,
        confirmText: string,
        cancelText: string,
    ): Promise<boolean> {
        const { confirmed } = await request({ text, confirmText, cancelText });

        return confirmed;
    }
</script>

<svelte:window {onkeydown} />

<Dialog bind:open onOpenChange={(value) => !value && close(false)}>
    <DialogContent>
        <form
            bind:this={form}
            data-testid="dialog"
            aria-label="Chat"
            class="space-y-4"
            {onsubmit}
        >
            <p data-testid="dialog-message" class="text-sm text-foreground">
                {view.text}
            </p>
            <Input
                bind:value={view.value}
                data-testid="dialog-input"
                autocomplete="off"
                hidden={!view.withInput}
            />
            <DialogFooter>
                {#if view.withCancel}
                    <Button
                        type="button"
                        variant="secondary"
                        data-testid="dialog-cancel"
                        onclick={() => close(false)}
                    >
                        {view.cancelText}
                    </Button>
                {/if}
                <Button type="submit" data-testid="dialog-confirm">
                    {view.confirmText}
                </Button>
            </DialogFooter>
        </form>
    </DialogContent>
</Dialog>
