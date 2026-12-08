// DOM building for the chat. User text is only ever set through textContent, never parsed as HTML.
// Tailwind finds class names in this file, so every class is written out in full.

function el(tag, attributes = {}, text) {
    const element = document.createElement(tag);
    for (const [name, value] of Object.entries(attributes)) {
        element.setAttribute(name, value);
    }
    if (text !== undefined) {
        element.textContent = text;
    }

    return element;
}

function byTestId(id) {
    return document.querySelector(`[data-testid=${id}]`);
}

/** The connection status and socket id in the page's connection bar. */
export function connection(status, socketId) {
    byTestId('connection-status').textContent = status;
    byTestId('socket-id').textContent = socketId || '—';
}

/** The "Online" count in the connection bar (signed-in users only). */
export function onlineCount(count) {
    const element = byTestId('online-count');
    if (element) {
        element.textContent = String(count);
    }
}

export function tab(type, name) {
    return el(
        'button',
        {
            type: 'button',
            role: 'tab',
            'data-testid': 'tab',
            'data-type': type,
            'data-room': name,
            'aria-selected': 'false',
            class: '-mb-px rounded-t border border-transparent px-3 py-2 text-sm hover:bg-gray-50 aria-selected:border-gray-200 aria-selected:border-b-white aria-selected:bg-white aria-selected:font-semibold',
        },
        `${name} (${type})`,
    );
}

/**
 * A room's pane. Every pane stays in the DOM; inactive ones are hidden, so each keeps its messages and draft.
 */
export function pane(type, name, user) {
    const isPrivate = type === 'private';
    const input = 'w-full rounded border border-gray-300 px-3 py-2';
    const button = 'rounded px-4 py-2 text-sm';

    const parts = {
        pane: el('div', {
            role: 'tabpanel',
            'data-testid': 'pane',
            'data-type': type,
            'data-room': name,
            class: 'mt-3 space-y-2',
        }),
        list: el('div', { class: 'h-72 overflow-y-auto rounded border border-gray-200 p-2 text-sm' }),
        input: el('input', {
            type: 'text',
            'data-testid': 'message-input',
            placeholder: 'Message...',
            autocomplete: 'off',
            class: input,
        }),
        sendButton: el(
            'button',
            { type: 'button', 'data-testid': 'send', class: `${button} bg-gray-900 text-white hover:bg-gray-700` },
            isPrivate ? 'Send client message' : 'Broadcast message',
        ),
        leaveButton: el(
            'button',
            { type: 'button', 'data-testid': 'leave', class: `${button} bg-gray-200 hover:bg-gray-300` },
            'Leave room',
        ),
    };
    parts.pane.hidden = true;
    parts.pane.append(parts.list);

    if (isPrivate) {
        parts.typing = el('div', { 'data-testid': 'typing', class: 'h-5 text-sm text-gray-500' });
        parts.memberCount = el('span', { 'data-testid': 'member-count' }, '–');
        parts.memberList = el('ul', { 'data-testid': 'member-list', class: 'flex flex-wrap gap-2 text-sm text-gray-600' });
        const members = el('div', { class: 'text-sm' }, 'Members in chat: ');
        members.append(parts.memberCount);
        const clientName = el('input', {
            type: 'text',
            'data-testid': 'client-name',
            placeholder: 'Client name...',
            readonly: '',
            class: `${input} bg-gray-50`,
        });
        clientName.value = user?.name ?? '';
        parts.viaServer = el('input', { type: 'checkbox', 'data-testid': 'send-via-server' });
        const viaServerLabel = el('label', {
            class: 'flex items-center gap-2 text-sm',
            title: 'Posts the message to /api/private-event with this connection\'s socket id, and Laravel broadcasts it to the other members.',
        });
        viaServerLabel.append(parts.viaServer, 'Send via server (to others)');
        parts.viaServerHint = el('span', { 'data-testid': 'send-hint', class: 'text-sm text-gray-500' });
        parts.pane.append(parts.typing, members, parts.memberList, clientName);
        parts.viaServerRow = el('div', { class: 'flex flex-wrap items-center gap-x-3' });
        parts.viaServerRow.append(viaServerLabel, parts.viaServerHint);
    }

    const buttons = el('div', { class: 'flex justify-between gap-2' });
    buttons.append(parts.sendButton, parts.leaveButton);
    parts.pane.append(parts.input);
    if (isPrivate) {
        parts.pane.append(parts.viaServerRow);
    }
    parts.pane.append(buttons);

    return parts;
}

/**
 * One line in a room: "[time] " then an italic status, "<b>user</b>: text", "<b>You</b>: text (sent to others
 * via server)" in gray, or a bold broadcast.
 */
export function message(kind, text, user) {
    const line = el('div', { 'data-testid': 'message', 'data-kind': kind, ...(kind === 'sent' && { class: 'text-gray-500' }) });
    line.append(el('span', { 'data-testid': 'message-time', class: 'text-gray-500' }, `[${new Date().toLocaleTimeString()}]`), ' ');

    if (kind === 'status') {
        line.append(el('i', {}, String(text)));
    } else if (kind === 'user') {
        line.append(el('b', {}, String(user)), `: ${text}`);
    } else if (kind === 'sent') {
        line.append(el('b', {}, 'You'), `: ${text} `, el('i', {}, '(sent to others via server)'));
    } else if (kind === 'broadcast') {
        line.append(el('b', {}, String(text)));
    } else {
        throw new Error(`unknown message kind: ${kind}`);
    }

    return line;
}

export function members(parts, list) {
    parts.memberCount.textContent = String(list.length);
    parts.memberList.replaceChildren(...list.map((member) => el('li', {}, member?.name ?? String(member))));
}

export function scrollToBottom(list) {
    list.scrollTop = list.scrollHeight;
}
