import Echo from '@ably/laravel-echo';

window.Echo = new Echo({
    broadcaster: 'ably',
});
