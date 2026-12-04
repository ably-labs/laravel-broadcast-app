<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Testing\TestResponse;
use Tests\TestCase;

class BroadcastAuthTest extends TestCase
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

    public function test_a_guest_gets_a_guest_token(): void
    {
        $response = $this->postJson('/broadcasting/auth')->assertOk();

        $this->assertStringStartsWith('guest:', $this->claims($response)['x-ably-clientId']);
    }

    public function test_a_guest_keeps_the_same_guest_id_within_the_session(): void
    {
        $first = $this->claims($this->postJson('/broadcasting/auth')->assertOk())['x-ably-clientId'];
        $second = $this->claims($this->postJson('/broadcasting/auth')->assertOk())['x-ably-clientId'];

        $this->assertSame($first, $second);
    }

    public function test_a_guest_cannot_join_private_or_presence_rooms(): void
    {
        $this->postJson('/broadcasting/auth', ['channel_name' => 'private:room-1'])->assertForbidden();
        $this->postJson('/broadcasting/auth', ['channel_name' => 'presence:room-1'])->assertForbidden();
    }

    public function test_a_user_gets_a_token_for_a_private_room(): void
    {
        $user = User::factory()->create();

        $response = $this->actingAs($user)
            ->postJson('/broadcasting/auth', ['channel_name' => 'private:room-1'])
            ->assertOk();

        $claims = $this->claims($response);
        $this->assertSame((string) $user->id, $claims['x-ably-clientId']);
        $this->assertSame(
            ['subscribe', 'history', 'channel-metadata', 'presence', 'publish'],
            json_decode($claims['x-ably-capability'], true)['private:room-1'],
        );
    }

    public function test_a_user_gets_their_id_and_name_as_presence_data(): void
    {
        $user = User::factory()->create();

        $this->actingAs($user)
            ->postJson('/broadcasting/auth', ['channel_name' => 'presence:room-1'])
            ->assertOk()
            ->assertJsonPath('info', ['id' => $user->id, 'name' => $user->name]);
    }

    /**
     * The claims of the signed JWT in an auth response.
     *
     * @return array<string, mixed>
     */
    private function claims(TestResponse $response): array
    {
        [, $payload] = explode('.', $response->json('token'));

        return json_decode(base64_decode(strtr($payload, '-_', '+/')), true);
    }
}
