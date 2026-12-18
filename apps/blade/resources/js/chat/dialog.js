// Prompt, alert and confirm on the page's native <dialog> (no dialog library).

let dialog;
let message;
let input;
let confirmButton;
let cancelButton;

function elements() {
    if (!dialog) {
        dialog = document.querySelector('[data-testid=dialog]');
        message = dialog.querySelector('[data-testid=dialog-message]');
        input = dialog.querySelector('[data-testid=dialog-input]');
        confirmButton = dialog.querySelector('[data-testid=dialog-confirm]');
        cancelButton = dialog.querySelector('[data-testid=dialog-cancel]');

        // Enter in the input confirms (the form's implicit submit would use the first button, Cancel)
        input.addEventListener('keydown', (event) => {
            if (event.key === 'Enter') {
                event.preventDefault();
                dialog.close('confirm');
            }
        });
    }
}

// One dialog at a time: a dialog requested while another is open (for example a channel error during a
// prompt) is shown after the open one closes.
let queue = Promise.resolve();

/**
 * Show the dialog and resolve when it closes: { confirmed, value }. Esc counts as cancel.
 */
function open(options) {
    const shown = queue.then(() => show(options));
    queue = shown.catch(() => {});

    return shown;
}

function show({ text, withInput = false, confirmText = 'OK', cancelText = 'Cancel', withCancel = true }) {
    elements();
    message.textContent = text;
    input.hidden = !withInput;
    input.value = '';
    confirmButton.textContent = confirmText;
    cancelButton.textContent = cancelText;
    cancelButton.hidden = !withCancel;
    dialog.returnValue = '';

    return new Promise((resolve) => {
        dialog.addEventListener(
            'close',
            () => resolve({ confirmed: dialog.returnValue === 'confirm', value: input.value }),
            { once: true },
        );
        dialog.showModal();
        (withInput ? input : confirmButton).focus();
    });
}

/** Ask for a name: resolves the trimmed text, or null when it's blank or the dialog was cancelled. */
export async function prompt(text) {
    const { confirmed, value } = await open({ text, withInput: true });
    const trimmed = value.trim();

    return confirmed && trimmed ? trimmed : null;
}

export async function alert(text) {
    await open({ text, withCancel: false });
}

export async function confirm(text, confirmText, cancelText) {
    const { confirmed } = await open({ text, confirmText, cancelText });

    return confirmed;
}
