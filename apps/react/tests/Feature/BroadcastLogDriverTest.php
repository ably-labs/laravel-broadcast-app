<?php

namespace Tests\Feature;

use App\Events\PublicMessageEvent;
use Illuminate\Support\Facades\Log;
use Tests\TestCase;

class BroadcastLogDriverTest extends TestCase
{
    public function test_the_public_event_name_channel_and_payload(): void
    {
        config(['broadcasting.default' => 'log']);
        Log::spy();

        broadcast(new PublicMessageEvent('room-1', 'hi'));

        Log::shouldHaveReceived('info')->withArgs(function (string $message) {
            return str_contains($message, 'PublicMessageEvent')
                && str_contains($message, 'room-1')
                && str_contains($message, '"channelName": "room-1"')
                && str_contains($message, '"message": "hi"');
        })->once();
    }
}
