<?php

use App\Models\User;
use Illuminate\Support\Facades\Broadcast;

// User authentication is allowed for private or presence channel returning truthy value and denied for falsy value.
// Presence channels are private channels with additional presence functionality.
// https://laravel.com/docs/broadcasting#authorizing-presence-channels
Broadcast::channel('room-{roomId}', function (User $user, $roomId) {
    if ($user->canJoinRoom($roomId)) {
        return ['id' => $user->id, 'name' => $user->name, 'ably-capability' => ['subscribe', 'history', 'channel-metadata', 'presence', 'publish']];
    }

    return false;
});
