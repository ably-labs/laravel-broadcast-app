<!DOCTYPE html>
<html lang="{{ str_replace('_', '-', app()->getLocale()) }}">
    <head>
        <meta charset="utf-8">
        <meta name="viewport" content="width=device-width, initial-scale=1">
        <meta name="csrf-token" content="{{ csrf_token() }}">

        <title>{{ isset($title) ? $title.' - ' : '' }}{{ config('app.name', 'Laravel') }}</title>

        @fonts

        @if (file_exists(public_path('build/manifest.json')) || file_exists(public_path('hot')))
            @vite(['resources/css/app.css', 'resources/js/app.js'])
        @endif
    </head>
    <body class="min-h-screen bg-white text-gray-900 antialiased">
        <nav class="flex flex-wrap items-center justify-between gap-2 border-b border-gray-200 px-4 py-2">
            <a href="{{ url('/') }}" class="flex items-center gap-2 font-semibold">
                <img src="{{ asset('images/ably-logo.svg') }}" alt="Ably" class="h-6">
                {{ config('app.name', 'Laravel') }}
            </a>

            @guest
                <div class="flex gap-4">
                    <a href="{{ route('login') }}" class="hover:underline">Log in</a>
                    <a href="{{ route('register') }}" class="hover:underline">Register</a>
                </div>
            @else
                {{-- A native disclosure element, so the menu and the logout form work without JavaScript --}}
                <details class="relative" data-testid="user-menu">
                    <summary class="cursor-pointer list-none rounded px-2 py-1 hover:bg-gray-100">{{ auth()->user()->name }}</summary>
                    <div class="absolute right-0 z-10 mt-2 w-40 rounded border border-gray-200 bg-white p-1 shadow">
                        <form method="POST" action="{{ route('logout') }}">
                            @csrf
                            <button type="submit" data-test="logout-button" class="w-full rounded px-3 py-2 text-left hover:bg-gray-100">Log out</button>
                        </form>
                    </div>
                </details>
            @endguest
        </nav>

        <main class="mx-auto max-w-4xl p-4">
            {{ $slot }}
        </main>
    </body>
</html>
