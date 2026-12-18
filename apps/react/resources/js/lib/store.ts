import { useSyncExternalStore } from 'react';

/** A tiny shared store for state that several separate components read (no provider needed). */
export function createStore<T>(initial: T) {
    let state = initial;
    const listeners = new Set<() => void>();

    return {
        get: () => state,
        set: (next: (current: T) => T) => {
            state = next(state);
            listeners.forEach((listener) => listener());
        },
        use: () =>
            useSyncExternalStore(
                (listener) => {
                    listeners.add(listener);

                    return () => void listeners.delete(listener);
                },
                () => state,
                () => state,
            ),
    };
}
