<?php

namespace Tests\Feature;

use Ably\LaravelBroadcaster\AblyBroadcaster;
use Illuminate\Foundation\Http\Middleware\PreventRequestForgery;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Broadcast;
use Illuminate\Support\Facades\Route;
use Tests\TestCase;

class BroadcastingSetupTest extends TestCase
{
    public function test_the_ably_connection_uses_the_ably_laravel_broadcaster(): void
    {
        // Without the package's service provider, Laravel would fall back to its own Pusher-protocol Ably driver
        $this->assertSame('ably', config('broadcasting.connections.ably.driver'));
        $this->assertInstanceOf(AblyBroadcaster::class, Broadcast::driver('ably'));
    }

    public function test_the_broadcasting_auth_route_is_registered_in_the_web_group_without_csrf(): void
    {
        $route = Route::getRoutes()->match(Request::create('/broadcasting/auth', 'POST'));

        $this->assertContains('web', $route->gatherMiddleware());
        $this->assertContains(PreventRequestForgery::class, $route->excludedMiddleware());
    }
}
