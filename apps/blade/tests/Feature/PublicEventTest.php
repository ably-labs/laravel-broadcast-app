<?php

namespace Tests\Feature;

use App\Events\PrivateMessageEvent;
use App\Events\PublicMessageEvent;
use Illuminate\Broadcasting\Channel;
use Illuminate\Contracts\Broadcasting\ShouldBroadcastNow;
use Illuminate\Support\Facades\Event;
use Tests\TestCase;

class PublicEventTest extends TestCase
{
    public function test_both_chat_events_broadcast_without_a_queue(): void
    {
        $this->assertContains(ShouldBroadcastNow::class, class_implements(PublicMessageEvent::class));
        $this->assertContains(ShouldBroadcastNow::class, class_implements(PrivateMessageEvent::class));
    }

    public function test_a_guest_can_broadcast_a_public_message(): void
    {
        Event::fake([PublicMessageEvent::class]);

        $this->postJson(route('public-event'), ['channelName' => 'room-1', 'message' => 'hi'])->assertOk();

        Event::assertDispatched(PublicMessageEvent::class, function (PublicMessageEvent $event) {
            return $event->channelName === 'room-1'
                && $event->message === 'hi'
                && $event->broadcastOn() == [new Channel('room-1')];
        });
    }

    public function test_public_messages_are_throttled_to_60_a_minute(): void
    {
        Event::fake([PublicMessageEvent::class]);

        for ($i = 0; $i < 60; $i++) {
            $this->postJson('/api/public-event', ['channelName' => 'room-1', 'message' => "hi $i"])->assertOk();
        }

        $this->postJson('/api/public-event', ['channelName' => 'room-1', 'message' => 'one too many'])
            ->assertTooManyRequests();
    }
}
