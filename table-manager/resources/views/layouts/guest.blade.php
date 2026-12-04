<!DOCTYPE html>
<html lang="{{ str_replace('_', '-', app()->getLocale()) }}" class="dark">
    <head>
        <meta charset="utf-8">
        <meta name="viewport" content="width=device-width, initial-scale=1">
        <meta name="csrf-token" content="{{ csrf_token() }}">

        <title>{{ $title ?? (request()->routeIs('password.request') ? 'Zmiana hasła | FreeRoll' : (request()->routeIs('password.reset') ? 'Ustaw nowe hasło | FreeRoll' : (request()->routeIs('verification.notice') ? 'Potwierdź adres e-mail | FreeRoll' : (request()->routeIs('password.confirm') ? 'Potwierdź hasło | FreeRoll' : 'Zaloguj się | FreeRoll')))) }}</title>

        @if (config('vtt.seo'))
            <meta name="robots" content="noindex, nofollow">
        @endif

        <link rel="icon" type="image/png" href="{{ asset('images/logo.png') }}">

        <link rel="preconnect" href="https://fonts.bunny.net">
        <link href="https://fonts.bunny.net/css?family=figtree:400,500,600&display=swap" rel="stylesheet" />

        @vite(['resources/css/app.css', 'resources/js/app.js'])
    </head>
    <body class="font-sans text-gray-100 antialiased">
        <x-app-background />
        @if (config('vtt.seo'))
            <div class="relative z-10 flex min-h-screen flex-col">
                <x-marketing.header />
                <div class="flex flex-1 flex-col items-center justify-center px-4 py-10">
                    <x-content-panel class="w-full sm:max-w-md px-6 py-8">
                        <div class="text-center">
                            <a href="{{ route('home') }}" class="inline-block">
                                <x-application-logo class="h-24 w-auto mx-auto" />
                            </a>
                            <p class="mt-3 text-sm tracking-wide text-gray-400">FreeRoll Table Manager</p>
                        </div>
                        <div class="mt-6">
                            {{ $slot }}
                        </div>
                    </x-content-panel>
                </div>
                <x-marketing.footer />
            </div>
        @else
            <div class="relative z-10 min-h-screen flex flex-col sm:justify-center items-center pt-6 sm:pt-0">
                <x-content-panel class="w-full sm:max-w-md mt-6 px-6 py-8">
                    <div class="text-center">
                        <a href="/" wire:navigate class="inline-block">
                            <x-application-logo class="h-24 w-auto mx-auto" />
                        </a>
                        <p class="mt-3 text-sm tracking-wide text-gray-400">FreeRoll Table Manager</p>
                    </div>
                    <div class="mt-6">
                        {{ $slot }}
                    </div>
                </x-content-panel>
            </div>
        @endif
    </body>
</html>
