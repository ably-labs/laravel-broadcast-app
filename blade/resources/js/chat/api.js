// The public message goes through Laravel (POST /api/public-event), which broadcasts PublicMessageEvent.

function csrfToken() {
    return document.querySelector('meta[name="csrf-token"]')?.getAttribute('content') ?? '';
}

export async function postPublicMessage(url, channelName, message) {
    const response = await fetch(url, {
        method: 'POST',
        credentials: 'same-origin',
        headers: {
            'Content-Type': 'application/json',
            Accept: 'application/json',
            'X-Requested-With': 'XMLHttpRequest',
            'X-CSRF-TOKEN': csrfToken(),
        },
        body: JSON.stringify({ channelName, message }),
    });

    if (!response.ok) {
        throw new Error(`POST ${url} failed with HTTP ${response.status}`);
    }
}
