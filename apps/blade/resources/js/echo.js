import Echo from '@ably/laravel-echo';

window.Echo = new Echo({
    broadcaster: 'ably',
    ...(import.meta.env.VITE_ABLY_ENDPOINT ? { endpoint: import.meta.env.VITE_ABLY_ENDPOINT } : {}),
});
