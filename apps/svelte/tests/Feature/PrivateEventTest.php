<?php

namespace Tests\Feature;

use App\Events\PrivateMessageEvent;
use App\Models\User;
use Illuminate\Broadcasting\PrivateChannel;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Event;
use Tests\TestCase;

class PrivateEventTest extends TestCase
{
    use RefreshDatabase;

    public function test_a_guest_cannot_send_a_private_message(): void
    {
        Event::fake([PrivateMessageEvent::class]);

        $this->postJson(route('private-event'), ['channelName' => 'room-1', 'message' => 'hi'])
            ->assertUnauthorized();

        Event::assertNotDispatched(PrivateMessageEvent::class);
    }

    public function test_a_user_can_send_a_private_message(): void
    {
        Event::fake([PrivateMessageEvent::class]);

        $this->actingAs(User::factory()->create())
            ->postJson(route('private-event'), ['channelName' => 'room-1', 'message' => 'hi'])
            ->assertOk();

        Event::assertDispatched(PrivateMessageEvent::class, function (PrivateMessageEvent $event) {
            return $event->message === 'hi' && $event->broadcastOn() == [new PrivateChannel('room-1')];
        });
    }

    public function test_to_others_excludes_the_sender_socket(): void
    {
        Event::fake([PrivateMessageEvent::class]);

        $this->actingAs(User::factory()->create())
            ->withHeader('X-Socket-ID', 'sender-socket')
            ->postJson(route('private-event'), ['channelName' => 'room-1', 'message' => 'hi', 'to_others' => 1])
            ->assertOk();

        Event::assertDispatched(PrivateMessageEvent::class, fn (PrivateMessageEvent $event) => $event->socket === 'sender-socket');
    }
}
