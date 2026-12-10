<script setup lang="ts">
import { nextTick, reactive, ref } from 'vue';
import { Button } from '@/components/ui/button';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogTitle,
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

const state = reactive({
    open: false,
    text: '',
    withInput: false,
    confirmText: 'OK',
    cancelText: 'Cancel',
    withCancel: true,
    value: '',
});

const input = ref<{ $el: HTMLInputElement } | null>(null);
const confirmButton = ref<{ $el: HTMLButtonElement } | null>(null);

let resolveOpen: ((result: Result) => void) | null = null;
let queue: Promise<unknown> = Promise.resolve();

function show(options: Options): Promise<Result> {
    Object.assign(state, {
        open: true,
        text: options.text,
        withInput: options.withInput ?? false,
        confirmText: options.confirmText ?? 'OK',
        cancelText: options.cancelText ?? 'Cancel',
        withCancel: options.withCancel ?? true,
        value: '',
    });

    return new Promise((resolve) => {
        resolveOpen = resolve;
    });
}

function open(options: Options): Promise<Result> {
    const shown = queue.then(() => show(options));
    queue = shown.catch(() => {});

    return shown;
}

function close(confirmed: boolean): void {
    if (!state.open) {
        return;
    }

    state.open = false;
    resolveOpen?.({ confirmed, value: state.value });
    resolveOpen = null;
}

function focusFirst(event: Event): void {
    event.preventDefault();
    void nextTick(() =>
        (state.withInput ? input.value : confirmButton.value)?.$el.focus(),
    );
}

/** Ask for a name: resolves the trimmed text, or null when it's blank or the dialog was cancelled. */
async function prompt(text: string): Promise<string | null> {
    const { confirmed, value } = await open({ text, withInput: true });
    const trimmed = value.trim();

    return confirmed && trimmed ? trimmed : null;
}

async function alert(text: string): Promise<void> {
    await open({ text, withCancel: false });
}

async function confirm(
    text: string,
    confirmText: string,
    cancelText: string,
): Promise<boolean> {
    const { confirmed } = await open({ text, confirmText, cancelText });

    return confirmed;
}

defineExpose({ prompt, alert, confirm });
</script>

<template>
    <Dialog
        :open="state.open"
        @update:open="(open: boolean) => !open && close(false)"
    >
        <DialogContent
            data-testid="dialog"
            :show-close-button="false"
            @open-auto-focus="focusFirst"
        >
            <form class="space-y-4" @submit.prevent="close(true)">
                <DialogTitle class="sr-only">Chat</DialogTitle>
                <DialogDescription
                    data-testid="dialog-message"
                    class="text-sm text-foreground"
                >
                    {{ state.text }}
                </DialogDescription>
                <Input
                    v-show="state.withInput"
                    ref="input"
                    v-model="state.value"
                    data-testid="dialog-input"
                    autocomplete="off"
                />
                <DialogFooter class="gap-2">
                    <Button
                        v-if="state.withCancel"
                        type="button"
                        variant="secondary"
                        data-testid="dialog-cancel"
                        @click="close(false)"
                    >
                        {{ state.cancelText }}
                    </Button>
                    <Button
                        ref="confirmButton"
                        type="submit"
                        data-testid="dialog-confirm"
                    >
                        {{ state.confirmText }}
                    </Button>
                </DialogFooter>
            </form>
        </DialogContent>
    </Dialog>
</template>
