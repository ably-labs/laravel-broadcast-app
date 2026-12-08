<?php

use App\Events\PrivateMessageEvent;
use App\Events\PublicMessageEvent;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Route;

Route::inertia('/', 'Welcome')->name('home');

Route::middleware(['auth', 'verified'])->group(function () {
    Route::inertia('dashboard', 'Dashboard')->name('dashboard');
});

require __DIR__.'/settings.php';

// Important Note -
// Publishing message through laravel to ably allows request throttling, and filtering + persistent storage for messages.
// Public channel allows to publish messages only through laravel to ably.
// Private/Presence channels allows to send/publish messages in two ways
// 1. Through laravel to ably [ echo-client1 -> laravel -> ably -> echo-client2, echo-client3, echo-client4... ]
// 2. Through client-events [ echo-client1 -> ably -> echo-client2, echo-client3, echo-client4... ]
// Publishing via client-events is faster than through laravel, since there is no intermediate party involved.
// Read more about client-events => https://laravel.com/docs/broadcasting#client-events
//
// Both routes are in the web group, so they use the session (auth) and CSRF protection.

// Public broadcast for a guest user.
// Throttle to 60 requests/1 minute per ip address.
// This is generally to prevent DOS attack/message spamming on public channels.
// If using reverse proxy, make sure to configure IP properly, since all incoming requests will have same IP address.
Route::post('/api/public-event', function (Request $request) {
    $channelName = (string) $request->post('channelName');
    $message = $request->post('message');
    broadcast(new PublicMessageEvent($channelName, $message));
})->middleware('throttle:60,1')->name('public-event'); // 60 requests/minute are allowed.

// Private broadcast for an authenticated user.
// If request throttling is enabled, it will be per user session instead of ip address.
// Used by the private room's "Send via server (to others)" option; without it, client events are used.
Route::post('/api/private-event', function (Request $request) {
    $channelName = (string) $request->post('channelName');
    $message = $request->post('message');
    if ($request->input('to_others')) {
        broadcast(new PrivateMessageEvent($channelName, $message))->toOthers();
    } else {
        broadcast(new PrivateMessageEvent($channelName, $message));
    }
})->middleware('auth')->name('private-event'); // Only authenticated users are allowed (https://laravel.com/docs/authentication#protecting-routes)
