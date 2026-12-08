<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class ChannelAuthorizationTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        config(['broadcasting.default' => 'ably']);
        // Channel callbacks are registered on the default connection when the app boots ("null" in phpunit.xml),
        // so register them again on the ably connection
        require base_path('routes/channels.php');
    }

    public function test_a_user_can_join_a_presence_room(): void
    {
        $user = User::factory()->create();

        $this->actingAs($user)
            ->postJson('/broadcasting/auth', ['channel_name' => 'presence:room-1'])
            ->assertOk()
            ->assertJsonPath('info.id', $user->id);
    }

    public function test_a_user_can_join_the_always_on_online_room(): void
    {
        $user = User::factory()->create();

        $this->actingAs($user)
            ->postJson('/broadcasting/auth', ['channel_name' => 'presence:room-online'])
            ->assertOk()
            ->assertJsonPath('info.name', $user->name);
    }

    public function test_a_user_who_may_not_join_the_room_is_denied(): void
    {
        $user = new class extends User
        {
            protected $table = 'users';

            public function canJoinRoom(string $roomId): bool
            {
                return false;
            }
        };
        $user->forceFill(User::factory()->raw())->save();

        $this->actingAs($user)
            ->postJson('/broadcasting/auth', ['channel_name' => 'private:room-1'])
            ->assertForbidden();
    }

    public function test_a_user_can_listen_to_their_own_notifications_channel(): void
    {
        $user = User::factory()->create();

        $response = $this->actingAs($user)
            ->postJson('/broadcasting/auth', ['channel_name' => 'private:App.Models.User.'.$user->id])
            ->assertOk()
            ->assertJsonStructure(['token']);

        [, $payload] = explode('.', $response->json('token'));
        $claims = json_decode(base64_decode(strtr($payload, '-_', '+/')), true);
        $this->assertSame(
            ['subscribe'],
            json_decode($claims['x-ably-capability'], true)['private:App.Models.User.'.$user->id],
        );
    }

    public function test_a_user_cannot_listen_to_another_users_notifications_channel(): void
    {
        $user = User::factory()->create();
        $other = User::factory()->create();

        $this->actingAs($user)
            ->postJson('/broadcasting/auth', ['channel_name' => 'private:App.Models.User.'.$other->id])
            ->assertForbidden();
    }

    public function test_a_guest_cannot_listen_to_a_notifications_channel(): void
    {
        $user = User::factory()->create();

        $this->postJson('/broadcasting/auth', ['channel_name' => 'private:App.Models.User.'.$user->id])
            ->assertForbidden();
    }
}
