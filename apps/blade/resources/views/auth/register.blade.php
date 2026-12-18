<x-layout title="Register">
    <div class="mx-auto mt-8 max-w-md rounded border border-gray-200 p-6 shadow-sm">
        <h1 class="mb-4 text-lg font-semibold">User Registration</h1>

        <form method="POST" action="{{ route('register.store') }}" class="space-y-4">
            @csrf

            <div>
                <label for="name" class="mb-1 block text-sm font-medium">Name</label>
                <input id="name" type="text" name="name" value="{{ old('name') }}" required autocomplete="name" autofocus
                       class="w-full rounded border border-gray-300 px-3 py-2 @error('name') border-red-500 @enderror">
                @error('name')
                    <p class="mt-1 text-sm text-red-600" role="alert">{{ $message }}</p>
                @enderror
            </div>

            <div>
                <label for="email" class="mb-1 block text-sm font-medium">Email Address</label>
                <input id="email" type="email" name="email" value="{{ old('email') }}" required autocomplete="email"
                       class="w-full rounded border border-gray-300 px-3 py-2 @error('email') border-red-500 @enderror">
                @error('email')
                    <p class="mt-1 text-sm text-red-600" role="alert">{{ $message }}</p>
                @enderror
            </div>

            <div>
                <label for="password" class="mb-1 block text-sm font-medium">Password</label>
                <input id="password" type="password" name="password" required autocomplete="new-password"
                       class="w-full rounded border border-gray-300 px-3 py-2 @error('password') border-red-500 @enderror">
                @error('password')
                    <p class="mt-1 text-sm text-red-600" role="alert">{{ $message }}</p>
                @enderror
            </div>

            <div>
                <label for="password-confirm" class="mb-1 block text-sm font-medium">Confirm Password</label>
                <input id="password-confirm" type="password" name="password_confirmation" required autocomplete="new-password"
                       class="w-full rounded border border-gray-300 px-3 py-2">
            </div>

            <div class="flex flex-wrap items-center gap-4">
                <button type="submit" class="rounded bg-gray-900 px-4 py-2 text-white hover:bg-gray-700">Sign up</button>
                <a href="{{ route('login') }}" class="text-sm hover:underline">Already registered? Log in</a>
            </div>
        </form>
    </div>
</x-layout>
