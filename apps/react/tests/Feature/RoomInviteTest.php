<?php

namespace Tests\Feature;

use App\Models\User;
use App\Notifications\RoomInvite;
use Illuminate\Broadcasting\PrivateChannel;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Notifications\Events\BroadcastNotificationCreated;
use Illuminate\Notifications\Messages\BroadcastMessage;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Event;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Notification;
use Tests\TestCase;

class RoomInviteTest extends TestCase
{
    use RefreshDatabase;

    // CSRF protection is skipped while testing, so the end-to-end tests are what cover it.

    public function test_a_guest_cannot_invite(): void
    {
        Notification::fake();
        $bob = User::factory()->create();

        $this->postJson(route('room-invite'), ['user_id' => $bob->id, 'room' => 'room-1'])
            ->assertUnauthorized();

        Notification::assertNothingSent();
    }

    public function test_a_user_can_invite_another_user(): void
    {
        Notification::fake();
        $alice = User::factory()->create(['name' => 'Alice']);
        $bob = User::factory()->create(['name' => 'Bob']);

        $this->actingAs($alice)
            ->postJson(route('room-invite'), ['user_id' => $bob->id, 'room' => 'room-1'])
            ->assertNoContent();

        Notification::assertSentTo($bob, RoomInvite::class, fn (RoomInvite $invite, array $channels) => $channels === ['broadcast']
            && $invite->from === 'Alice'
            && $invite->room === 'room-1');
        Notification::assertSentToTimes($bob, RoomInvite::class, 1);
        Notification::assertNotSentTo($alice, RoomInvite::class);
    }

    public function test_the_sender_name_comes_from_the_session(): void
    {
        Notification::fake();
        $alice = User::factory()->create(['name' => 'Alice']);
        $bob = User::factory()->create();

        $this->actingAs($alice)
            ->postJson(route('room-invite'), ['user_id' => $bob->id, 'room' => 'room-1', 'from' => 'Mallory', 'name' => 'Mallory', 'sender' => 'Mallory'])
            ->assertNoContent();

        Notification::assertSentTo($bob, RoomInvite::class, fn (RoomInvite $invite) => $invite->from === 'Alice');
    }

    public function test_a_user_cannot_invite_themselves(): void
    {
        Notification::fake();
        $alice = User::factory()->create();

        foreach ([$alice->id, (string) $alice->id, '+'.$alice->id] as $id) {
            $this->actingAs($alice)
                ->postJson(route('room-invite'), ['user_id' => $id, 'room' => 'room-1'])
                ->assertUnprocessable()
                ->assertJsonValidationErrors('user_id');
        }

        Notification::assertNothingSent();
    }

    public function test_the_recipient_must_exist(): void
    {
        Notification::fake();
        $alice = User::factory()->create();

        foreach ([999999, 'bob', null] as $id) {
            $this->actingAs($alice)
                ->postJson(route('room-invite'), ['user_id' => $id, 'room' => 'room-1'])
                ->assertUnprocessable()
                ->assertJsonValidationErrors('user_id');
        }

        Notification::assertNothingSent();
    }

    public function test_the_room_name_must_follow_the_channel_pattern(): void
    {
        Notification::fake();
        $alice = User::factory()->create();
        $bob = User::factory()->create();

        foreach ([null, 'lobby', 'news', 'room-', 'room-a.b', 'room-online', 'room-'.str_repeat('a', 60), ['room-1']] as $room) {
            $this->actingAs($alice)
                ->postJson(route('room-invite'), ['user_id' => $bob->id, 'room' => $room])
                ->assertUnprocessable()
                ->assertJsonValidationErrors('room');
        }

        Notification::assertNothingSent();
    }

    public function test_a_user_who_may_not_join_the_room_cannot_invite_in_it(): void
    {
        Notification::fake();
        $restricted = new class extends User
        {
            protected $table = 'users';

            /** @var list<string> */
            public array $asked = [];

            public function canJoinRoom(string $roomId): bool
            {
                $this->asked[] = $roomId;

                return false;
            }
        };
        $restricted->forceFill(User::factory()->raw())->save();
        $other = User::factory()->create();

        $this->actingAs($restricted)
            ->postJson(route('room-invite'), ['user_id' => $other->id, 'room' => 'room-1'])
            ->assertForbidden();

        // Like the channel callback, the check gets the room id, not the channel name
        $this->assertSame(['1'], $restricted->asked);
        Notification::assertNothingSent();
    }

    public function test_invites_are_throttled_apart_from_public_messages(): void
    {
        Notification::fake();
        $alice = User::factory()->create();
        $bob = User::factory()->create();

        // Public messages count against another limit, so they do not use up the invites
        for ($i = 0; $i < 20; $i++) {
            $this->actingAs($alice)->postJson(route('public-event'), ['channelName' => 'room-1', 'message' => 'hi']);
        }

        for ($i = 0; $i < 10; $i++) {
            $this->actingAs($alice)
                ->postJson(route('room-invite'), ['user_id' => $bob->id, 'room' => 'room-1'])
                ->assertNoContent();
        }

        $this->actingAs($alice)
            ->postJson(route('room-invite'), ['user_id' => $bob->id, 'room' => 'room-1'])
            ->assertStatus(429);
    }

    public function test_the_broadcast_message_is_sent_on_the_sync_connection(): void
    {
        $message = (new RoomInvite('Alice', 'room-1'))->toBroadcast(new User);

        $this->assertInstanceOf(BroadcastMessage::class, $message);
        $this->assertSame(['from' => 'Alice', 'room' => 'room-1'], $message->data);
        $this->assertSame('sync', $message->connection);
    }

    public function test_the_invite_is_published_during_the_request_without_a_queue_worker(): void
    {
        config(['broadcasting.default' => 'log', 'queue.default' => 'database']);
        Log::spy();
        $bob = User::factory()->create();

        $bob->notify(new RoomInvite('Alice', 'room-1'));

        Log::shouldHaveReceived('info')->withArgs(function (string $message) use ($bob) {
            return str_contains($message, 'BroadcastNotificationCreated')
                && str_contains($message, 'App.Models.User.'.$bob->id)
                && str_contains($message, '"from": "Alice"')
                && str_contains($message, '"room": "room-1"');
        })->once();
        $this->assertSame(0, DB::table('jobs')->count());
    }

    public function test_the_event_goes_to_the_private_user_channel(): void
    {
        Event::fake([BroadcastNotificationCreated::class]);
        $bob = User::factory()->create();

        $bob->notify(new RoomInvite('Alice', 'room-1'));

        Event::assertDispatched(BroadcastNotificationCreated::class, function (BroadcastNotificationCreated $event) use ($bob) {
            $payload = $event->broadcastWith();

            return $event->broadcastOn() == [new PrivateChannel('App.Models.User.'.$bob->id)]
                && $event->connection === 'sync'
                && $payload['from'] === 'Alice'
                && $payload['room'] === 'room-1'
                && is_string($payload['id'])
                && $payload['type'] === RoomInvite::class;
        });
    }
}
