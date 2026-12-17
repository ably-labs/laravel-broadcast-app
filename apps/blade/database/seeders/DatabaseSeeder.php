<?php

namespace Database\Seeders;

use App\Models\User;
use Illuminate\Database\Console\Seeds\WithoutModelEvents;
use Illuminate\Database\Seeder;

class DatabaseSeeder extends Seeder
{
    use WithoutModelEvents;

    /**
     * Seed the application's database.
     */
    public function run(): void
    {
        // User::factory(10)->create();

        // Demo accounts for quick manual testing. They use weak passwords,
        // so they are only created in the local environment.
        if (app()->environment('local')) {
            $this->createUser('Test User', 'test@example.com');
            $this->createUser('Alice', 'alice@test.com', '1234');
            $this->createUser('Bob', 'bob@test.com', '1234');
        }
    }

    /**
     * Create a verified user unless one with the same email already exists.
     */
    private function createUser(string $name, string $email, ?string $password = null): void
    {
        if (User::where('email', $email)->exists()) {
            return;
        }

        User::factory()->create(array_filter([
            'name' => $name,
            'email' => $email,
            'password' => $password,
        ]));
    }
}
