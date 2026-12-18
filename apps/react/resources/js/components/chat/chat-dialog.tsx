import { useCallback, useState } from 'react';
import type { FormEvent, ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import {
    Dialog,
    DialogContent,
    DialogFooter,
    DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';

type DialogResult = { confirmed: boolean; value: string };

type DialogRequest = {
    text: string;
    withInput: boolean;
    confirmText: string;
    cancelText: string;
    withCancel: boolean;
    resolve: (result: DialogResult) => void;
};

export type ChatDialog = {
    /** The dialog itself: render it once. */
    element: ReactNode;
    /** Ask for a name: resolves the trimmed text, or null when it's blank or the dialog was cancelled. */
    prompt: (text: string) => Promise<string | null>;
    alert: (text: string) => Promise<void>;
    confirm: (
        text: string,
        confirmText: string,
        cancelText: string,
    ) => Promise<boolean>;
};

/**
 * Prompt, alert and confirm on the kit's dialog. One dialog at a time: a dialog requested while another is
 * open (for example a channel error during a prompt) is shown after the open one closes.
 */
export function useChatDialog(): ChatDialog {
    const [queue, setQueue] = useState<DialogRequest[]>([]);
    const [value, setValue] = useState('');
    const current = queue.at(0);

    const open = useCallback(
        (request: Omit<DialogRequest, 'resolve'>) =>
            new Promise<DialogResult>((resolve) => {
                setQueue((requests) => [...requests, { ...request, resolve }]);
            }),
        [],
    );

    const close = (confirmed: boolean) => {
        if (!current) {
            return;
        }

        current.resolve({ confirmed, value });
        setValue('');
        setQueue((requests) => requests.slice(1));
    };

    const prompt = useCallback(
        async (text: string) => {
            const result = await open({
                text,
                withInput: true,
                confirmText: 'OK',
                cancelText: 'Cancel',
                withCancel: true,
            });
            const name = result.value.trim();

            return result.confirmed && name ? name : null;
        },
        [open],
    );

    const alert = useCallback(
        async (text: string) => {
            await open({
                text,
                withInput: false,
                confirmText: 'OK',
                cancelText: 'Cancel',
                withCancel: false,
            });
        },
        [open],
    );

    const confirm = useCallback(
        async (text: string, confirmText: string, cancelText: string) => {
            const result = await open({
                text,
                withInput: false,
                confirmText,
                cancelText,
                withCancel: true,
            });

            return result.confirmed;
        },
        [open],
    );

    const submit = (event: FormEvent) => {
        event.preventDefault();
        close(true);
    };

    const element = (
        <Dialog
            open={current !== undefined}
            onOpenChange={(isOpen) => {
                if (!isOpen) {
                    close(false);
                }
            }}
        >
            {current && (
                <DialogContent
                    data-testid="dialog"
                    aria-describedby={undefined}
                >
                    <form onSubmit={submit} className="grid gap-4">
                        <DialogTitle
                            data-testid="dialog-message"
                            className="text-sm leading-normal font-normal"
                        >
                            {current.text}
                        </DialogTitle>
                        {current.withInput && (
                            <Input
                                data-testid="dialog-input"
                                autoComplete="off"
                                value={value}
                                onChange={(event) =>
                                    setValue(event.target.value)
                                }
                            />
                        )}
                        <DialogFooter>
                            {current.withCancel && (
                                <Button
                                    type="button"
                                    variant="secondary"
                                    data-testid="dialog-cancel"
                                    onClick={() => close(false)}
                                >
                                    {current.cancelText}
                                </Button>
                            )}
                            <Button type="submit" data-testid="dialog-confirm">
                                {current.confirmText}
                            </Button>
                        </DialogFooter>
                    </form>
                </DialogContent>
            )}
        </Dialog>
    );

    return { element, prompt, alert, confirm };
}
