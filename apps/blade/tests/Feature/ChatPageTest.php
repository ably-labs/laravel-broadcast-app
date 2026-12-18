<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class ChatPageTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        $this->withoutVite();
    }

    public function test_a_guest_gets_the_chat_in_public_mode(): void
    {
        $this->get('/')
            ->assertOk()
            ->assertSee('data-testid="chat" data-mode="public"', false)
            ->assertDontSee('data-user-id', false)
            ->assertDontSee('data-invite-url', false)
            ->assertDontSee('data-testid="online-list"', false)
            ->assertDontSee('data-testid="invite-state"', false)
            ->assertDontSee('data-test="logout-button"', false);
    }

    public function test_a_signed_in_user_gets_the_chat_in_full_mode(): void
    {
        $user = User::factory()->create(['name' => 'Alice']);

        $this->actingAs($user)
            ->get('/')
            ->assertOk()
            ->assertSee('data-testid="chat" data-mode="full"', false)
            ->assertSee('data-user-id="'.$user->id.'"', false)
            ->assertSee('data-user-name="Alice"', false)
            ->assertSee('data-testid="online-count"', false)
            ->assertSee('data-invite-url="'.route('room-invite').'"', false)
            ->assertSee('data-testid="online-list"', false)
            ->assertSee('data-testid="invite-state"', false)
            ->assertSee('<form method="POST" action="'.route('logout').'">', false)
            ->assertSee('data-test="logout-button"', false);
    }
}
