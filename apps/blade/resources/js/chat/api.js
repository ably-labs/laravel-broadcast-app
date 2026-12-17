// Messages that go through Laravel: a public message (POST /api/public-event) and a private one sent to the others
// (POST /api/private-event), each of which Laravel broadcasts, and an invite (POST /api/room-invite), which Laravel
// sends to the invited user as a notification.

function csrfToken() {
    return document.querySelector('meta[name="csrf-token"]')?.getAttribute('content') ?? '';
}

async function post(url, body, headers = {}) {
    const response = await fetch(url, {
        method: 'POST',
        credentials: 'same-origin',
        headers: {
            'Content-Type': 'application/json',
            Accept: 'application/json',
            'X-Requested-With': 'XMLHttpRequest',
            'X-CSRF-TOKEN': csrfToken(),
            ...headers,
        },
        body: JSON.stringify(body),
    });

    if (!response.ok) {
        throw new Error(`POST ${url} failed with HTTP ${response.status}`);
    }
}

export function postPublicMessage(url, channelName, message) {
    return post(url, { channelName, message });
}

/** Laravel broadcasts to the room's other members; the socket id tells it which connection to leave out (toOthers). */
export function postPrivateMessage(url, channelName, message, socketId) {
    return post(url, { channelName, message, to_others: true }, { 'X-Socket-Id': socketId });
}

export function postInvite(url, userId, room) {
    return post(url, { user_id: userId, room });
}
