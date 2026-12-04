<!DOCTYPE html>
<html lang="{{ str_replace('_', '-', app()->getLocale()) }}" class="dark">
    <head>
        <meta charset="utf-8">
        <meta name="viewport" content="width=device-width, initial-scale=1">
        <meta name="csrf-token" content="{{ csrf_token() }}">

        <title>{{ $title ?? (request()->routeIs('profile') ? 'Profil | FreeRoll' : 'Twoje stoły | FreeRoll') }}</title>

        @if (config('vtt.seo'))
            <meta name="robots" content="noindex, nofollow">
        @endif

        <link rel="icon" type="image/png" href="{{ asset('images/logo.png') }}">

        <link rel="preconnect" href="https://fonts.bunny.net">
        <link href="https://fonts.bunny.net/css?family=figtree:400,500,600&display=swap" rel="stylesheet" />

        @vite(['resources/css/app.css', 'resources/js/app.js'])
    </head>
    <body class="font-sans antialiased text-gray-100">
        <x-app-background />
        <div @class(['relative z-10 min-h-screen', 'flex flex-col' => config('vtt.seo')])>
            @if (config('vtt.seo'))
                <x-marketing.header />
            @endif

            <livewire:layout.navigation />

            @if (isset($header))
                <header class="bg-vtt-panel border-b border-white/10 shadow">
                    <div class="max-w-7xl mx-auto py-6 px-4 sm:px-6 lg:px-8">
                        {{ $header }}
                    </div>
                </header>
            @endif

            <main @class(['flex-1' => config('vtt.seo')])>
                {{ $slot }}
            </main>

            @if (config('vtt.seo'))
                <x-marketing.footer />
            @endif
        </div>
    </body>
</html>
