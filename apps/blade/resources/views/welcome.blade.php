<x-layout>
    {{-- Connection bar: one per page --}}
    <div class="mb-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
        <span data-testid="frontend-name">(blade)</span>
        <span>Status: <span data-testid="connection-status">connecting</span></span>
        <span class="min-w-0 break-all">Socket: <code data-testid="socket-id">—</code></span>
        @auth
            <span>Online: <span data-testid="online-count">–</span></span>
            <label class="flex items-center gap-1"><input type="checkbox" data-testid="dnd" autocomplete="off"> Do not disturb</label>
            <span data-testid="invite-state" data-state="connecting">Invites: connecting...</span>
        @endauth
    </div>

    {{-- The chat: public rooms for guests (data-mode="public"), public and private rooms when signed in ("full") --}}
    <div id="chat" data-testid="chat" data-mode="{{ auth()->check() ? 'full' : 'public' }}"
         data-public-event-url="{{ route('public-event') }}" data-register-url="{{ route('register') }}"
         @auth data-private-event-url="{{ route('private-event') }}" data-user-id="{{ auth()->id() }}" data-user-name="{{ auth()->user()->name }}" data-invite-url="{{ route('room-invite') }}" @endauth>
        @auth
            {{-- Who is online, with an Invite button for each person who is not in the active private room --}}
            <section data-testid="online-panel" aria-labelledby="online-heading" class="mb-4 rounded border border-gray-200 p-3 text-sm">
                <h2 id="online-heading" class="font-semibold">Online</h2>
                <ul data-testid="online-list" class="max-h-40 overflow-y-auto"></ul>
                <p data-testid="invite-hint" class="text-gray-500"></p>
                <p data-testid="invite-status" role="status" aria-live="polite" class="text-gray-500"></p>
            </section>
        @endauth
        <div class="flex flex-wrap gap-2">
            <button type="button" data-testid="join-public" class="rounded bg-gray-900 px-4 py-2 text-sm text-white hover:bg-gray-700">Join public room</button>
            <button type="button" data-testid="join-private" class="rounded bg-gray-900 px-4 py-2 text-sm text-white hover:bg-gray-700">Join private room</button>
        </div>

        <div role="tablist" data-tabs class="mt-4 flex flex-wrap gap-1 border-b border-gray-200"></div>
        <div data-panes></div>
    </div>

    {{-- Prompts and alerts (resources/js/chat/dialog.js) --}}
    <dialog data-testid="dialog" class="m-auto w-full max-w-md rounded p-4 shadow-lg backdrop:bg-black/40">
        <form method="dialog">
            <p data-testid="dialog-message" class="text-sm"></p>
            <input type="text" data-testid="dialog-input" autocomplete="off" class="mt-3 w-full rounded border border-gray-300 px-3 py-2">
            <div class="mt-4 flex justify-end gap-2">
                <button value="cancel" data-testid="dialog-cancel" class="rounded bg-gray-200 px-4 py-2 text-sm hover:bg-gray-300">Cancel</button>
                <button value="confirm" data-testid="dialog-confirm" class="rounded bg-gray-900 px-4 py-2 text-sm text-white hover:bg-gray-700">OK</button>
            </div>
        </form>
    </dialog>

    {{-- Invite toasts (resources/js/chat/invite.js) --}}
    @auth
        <div data-testid="toasts" role="status" aria-live="polite" class="fixed bottom-4 right-4 z-20 flex max-h-[80vh] flex-col gap-2 overflow-y-auto"></div>
    @endauth
</x-layout>
