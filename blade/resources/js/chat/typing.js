import { TYPING_EXPIRY_MS, TYPING_THROTTLE_MS } from './contract.js';

/**
 * The names currently typing in one room. Each name expires TYPING_EXPIRY_MS after its last typing whisper.
 */
export class TypingTracker {
    constructor(onChange) {
        this.onChange = onChange;
        this.timers = new Map();
    }

    seen(name) {
        clearTimeout(this.timers.get(name));
        this.timers.set(
            name,
            setTimeout(() => {
                this.timers.delete(name);
                this.onChange(this.names());
            }, TYPING_EXPIRY_MS),
        );
        this.onChange(this.names());
    }

    names() {
        return [...this.timers.keys()];
    }

    dispose() {
        this.timers.forEach((timer) => clearTimeout(timer));
        this.timers.clear();
    }
}

/** "A is typing...", "A, B are typing..." or an empty string. */
export function typingText(names) {
    if (names.length === 0) {
        return '';
    }

    return `${names.join(', ')} ${names.length === 1 ? 'is' : 'are'} typing...`;
}

/** Returns a function that calls send() at most once per TYPING_THROTTLE_MS. */
export function throttle(send) {
    let last = 0;

    return () => {
        const now = Date.now();
        if (now - last >= TYPING_THROTTLE_MS) {
            last = now;
            send();
        }
    };
}
