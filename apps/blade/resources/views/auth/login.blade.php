<x-layout title="Login">
    <div class="mx-auto mt-8 max-w-md rounded border border-gray-200 p-6 shadow-sm">
        <h1 class="mb-4 text-lg font-semibold">Login</h1>

        <form method="POST" action="{{ route('login.store') }}" class="space-y-4">
            @csrf

            <div>
                <label for="email" class="mb-1 block text-sm font-medium">Email Address</label>
                <input id="email" type="email" name="email" value="{{ old('email') }}" required autocomplete="email" autofocus
                       class="w-full rounded border border-gray-300 px-3 py-2 @error('email') border-red-500 @enderror">
                @error('email')
                    <p class="mt-1 text-sm text-red-600" role="alert">{{ $message }}</p>
                @enderror
            </div>

            <div>
                <label for="password" class="mb-1 block text-sm font-medium">Password</label>
                <input id="password" type="password" name="password" required autocomplete="current-password"
                       class="w-full rounded border border-gray-300 px-3 py-2 @error('password') border-red-500 @enderror">
                @error('password')
                    <p class="mt-1 text-sm text-red-600" role="alert">{{ $message }}</p>
                @enderror
            </div>

            <label class="flex items-center gap-2 text-sm">
                <input type="checkbox" name="remember" {{ old('remember') ? 'checked' : '' }}>
                Remember Me
            </label>

            <div class="flex flex-wrap items-center gap-4">
                <button type="submit" class="rounded bg-gray-900 px-4 py-2 text-white hover:bg-gray-700">Login</button>

                @if (Route::has('password.request'))
                    <a href="{{ route('password.request') }}" class="text-sm hover:underline">Forgot Your Password?</a>
                @endif

                <a href="{{ route('register') }}" class="text-sm hover:underline">Register</a>
            </div>
        </form>
    </div>
</x-layout>
