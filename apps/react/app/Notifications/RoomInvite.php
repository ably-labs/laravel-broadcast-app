<?php

namespace App\Notifications;

use Illuminate\Notifications\Messages\BroadcastMessage;
use Illuminate\Notifications\Notification;

/**
 * Tells a user that another user invited them to join a room.
 * https://laravel.com/docs/notifications#broadcast-notifications
 */
class RoomInvite extends Notification
{
    public function __construct(public string $from, public string $room) {}

    /**
     * @return array<int, string>
     */
    public function via(object $notifiable): array
    {
        return ['broadcast'];
    }

    public function toBroadcast(object $notifiable): BroadcastMessage
    {
        // Broadcast notifications are queued. The "sync" connection sends this one during the request, so no queue worker is needed.
        return (new BroadcastMessage(['from' => $this->from, 'room' => $this->room]))->onConnection('sync');
    }
}
