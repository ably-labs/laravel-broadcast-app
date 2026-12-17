import { router, usePage } from '@inertiajs/react';
import { useCallback, useEffect, useReducer } from 'react';
import { useChatDialog } from '@/components/chat/chat-dialog';
import { OnlineList } from '@/components/chat/online-list';
import { PrivateRoom } from '@/components/chat/private-room';
import { PublicRoom } from '@/components/chat/public-room';
import { Button } from '@/components/ui/button';
import { ONLINE_ROOM, TEXT, errorStatus } from '@/lib/chat';
import type { RoomRef, RoomType } from '@/lib/chat';
import { takeJoin, useInvite } from '@/lib/invite';
import { dashboard, register } from '@/routes';

type RoomsState = { rooms: RoomRef[]; activeId: number | null; nextId: number };

type RoomsAction =
    | { type: 'open'; roomType: RoomType; name: string }
    | { type: 'activate'; id: number }
    | { type: 'remove'; id: number };

function roomsReducer(state: RoomsState, action: RoomsAction): RoomsState {
    switch (action.type) {
        case 'open': {
            // A room that is already open just becomes active
            const open = state.rooms.find(
                (room) =>
                    room.type === action.roomType && room.name === action.name,
            );
            if (open) {
                return { ...state, activeId: open.id };
            }

            const room = {
                id: state.nextId,
                name: action.name,
                type: action.roomType,
            };

            return {
                rooms: [...state.rooms, room],
                activeId: room.id,
                nextId: state.nextId + 1,
            };
        }

        case 'activate':
            return { ...state, activeId: action.id };

        case 'remove': {
            // Remove the tab; if it was active, the previous tab (or the first) becomes active
            const index = state.rooms.findIndex(
                (room) => room.id === action.id,
            );
            if (index === -1) {
                return state;
            }

            const rooms = state.rooms.filter((room) => room.id !== action.id);
            const activeId =
                state.activeId === action.id
                    ? ((rooms[index - 1] ?? rooms.at(0))?.id ?? null)
                    : state.activeId;

            return { ...state, rooms, activeId };
        }
    }
}

/**
 * The chat: join buttons, one tab per open room, and the rooms' panes.
 * - "public" mode (the Welcome page): public rooms only. "Join private room" offers registration to guests and
 *   sends signed-in users to the dashboard.
 * - "full" mode (the dashboard): public and private rooms.
 *
 * Every room is its own component: unmounting it (leaving the room, or leaving the page) leaves its channels.
 * Inactive panes stay mounted but hidden, so each room keeps its messages and draft.
 */
export function ChatRooms({ mode }: { mode: 'public' | 'full' }) {
    const { auth } = usePage().props;
    const user = auth.user ? { id: auth.user.id, name: auth.user.name } : null;
    const [state, dispatch] = useReducer(roomsReducer, {
        rooms: [],
        activeId: null,
        nextId: 1,
    });
    const dialog = useChatDialog();
    const { alert } = dialog;

    const joinPublic = async () => {
        const name = await dialog.prompt(TEXT.publicPrompt);
        if (name) {
            dispatch({ type: 'open', roomType: 'public', name });
        }
    };

    const joinPrivate = async () => {
        if (!user) {
            if (
                await dialog.confirm(
                    TEXT.guest,
                    TEXT.guestConfirm,
                    TEXT.guestCancel,
                )
            ) {
                router.visit(register());
            }

            return;
        }

        if (mode === 'public') {
            router.visit(dashboard());

            return;
        }

        const name = await dialog.prompt(TEXT.privatePrompt);
        if (!name) {
            return;
        }
        if (name === ONLINE_ROOM) {
            await alert(TEXT.private403);

            return;
        }
        dispatch({ type: 'open', roomType: 'private', name });
    };

    const onLeave = useCallback((room: RoomRef) => {
        dispatch({ type: 'remove', id: room.id });
    }, []);

    // A room that fails to subscribe is removed (its channels are left), so joining it again subscribes afresh
    const onError = useCallback(
        (room: RoomRef, err: unknown) => {
            console.error(err);
            dispatch({ type: 'remove', id: room.id });
            const status = errorStatus(err);
            if (room.type === 'public') {
                void alert(status === 401 ? TEXT.public401 : TEXT.publicError);
            } else {
                void alert(
                    status === 403 ? TEXT.private403 : TEXT.privateError,
                );
            }
        },
        [alert],
    );

    // A toast's Join from another page asks for its room to open here
    const { pendingJoin } = useInvite();
    useEffect(() => {
        const name = pendingJoin && mode === 'full' && user ? takeJoin() : null;
        if (name) {
            dispatch({ type: 'open', roomType: 'private', name });
        }
    }, [pendingJoin, mode, user]);

    const onSendError = useCallback(
        (err: unknown) => {
            console.error(err);
            void alert(TEXT.sendError);
        },
        [alert],
    );

    // Private rooms need a signed-in user
    const rooms = state.rooms.filter(
        (room) => room.type === 'public' || (mode === 'full' && user),
    );

    const onInviteError = useCallback(
        (err: unknown) => {
            console.error(err);
            void alert(TEXT.inviteError);
        },
        [alert],
    );

    // The Online list offers invites to the active room when it is private
    const active = rooms.find((room) => room.id === state.activeId);
    const activePrivate = active?.type === 'private' ? active.name : null;

    return (
        <div
            className={mode === 'full' && user ? 'lg:flex lg:gap-6' : undefined}
        >
            <div
                data-testid="chat"
                data-mode={mode}
                className="min-w-0 flex-1 space-y-3"
            >
                <div className="flex flex-wrap gap-2">
                    <Button
                        type="button"
                        data-testid="join-public"
                        onClick={() => void joinPublic()}
                    >
                        Join public room
                    </Button>
                    <Button
                        type="button"
                        data-testid="join-private"
                        onClick={() => void joinPrivate()}
                    >
                        Join private room
                    </Button>
                </div>

                <div role="tablist" className="flex flex-wrap gap-1 border-b">
                    {rooms.map((room) => (
                        <button
                            key={room.id}
                            type="button"
                            role="tab"
                            data-testid="tab"
                            data-type={room.type}
                            data-room={room.name}
                            aria-selected={room.id === state.activeId}
                            onClick={() =>
                                dispatch({ type: 'activate', id: room.id })
                            }
                            className="-mb-px rounded-t-md border border-transparent px-3 py-2 text-sm hover:bg-accent aria-selected:border-border aria-selected:border-b-background aria-selected:bg-background aria-selected:font-semibold"
                        >
                            {room.name} ({room.type})
                        </button>
                    ))}
                </div>

                {rooms.map((room) =>
                    room.type === 'private' && user ? (
                        <PrivateRoom
                            key={room.id}
                            room={room}
                            user={user}
                            active={room.id === state.activeId}
                            onLeave={onLeave}
                            onError={onError}
                            onSendError={onSendError}
                        />
                    ) : (
                        <PublicRoom
                            key={room.id}
                            room={room}
                            active={room.id === state.activeId}
                            onLeave={onLeave}
                            onError={onError}
                            onSendError={onSendError}
                        />
                    ),
                )}

                {dialog.element}
            </div>
            {mode === 'full' && user && (
                <aside className="mt-3 shrink-0 lg:mt-0 lg:w-64">
                    <OnlineList
                        activeRoom={activePrivate}
                        me={user.id}
                        onError={onInviteError}
                    />
                </aside>
            )}
        </div>
    );
}
