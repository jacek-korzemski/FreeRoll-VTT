@php
    $meta = \App\Support\MarketingCopy::changelogMeta();
    $version = \App\Support\Changelog::version();
    $entries = \App\Support\Changelog::entries();
    $newest = $entries[0]['version'] ?? 0;
@endphp

<x-marketing-layout current="changelog">
    <x-slot:meta>
        <x-marketing.meta
            :title="$meta['title']"
            :description="$meta['description']"
            :canonical="route('changelog')"
            :schema="\App\Support\MarketingCopy::changelogSchema($version)"
        />
    </x-slot:meta>

    <div class="rounded-2xl bg-vtt-panel/95 p-6 sm:p-8">
        <nav aria-label="Okruszki" class="text-sm text-gray-200">
            <ol class="flex flex-wrap items-center gap-2">
                <li><a href="{{ route('home') }}" class="underline decoration-white/30 underline-offset-4">Strona główna</a></li>
                <li aria-hidden="true">/</li>
                <li aria-current="page">Lista zmian</li>
            </ol>
        </nav>

        <h1 class="mt-6 text-4xl font-semibold leading-tight text-white sm:text-5xl">Nowości i zmiany w FreeRoll</h1>
        @if ($version > 0)
            <p class="mt-5 max-w-3xl text-lg leading-relaxed text-gray-200">
                Aktualna wersja aplikacji to <span class="font-semibold text-white">{{ $version }}</span>.
                Jeżeli dla Twojego stołu jest dostępna nowsza wersja, zaktualizujesz ją w panelu przyciskiem „Aktualizuj stół”.
            </p>
        @else
            <p class="mt-5 max-w-3xl text-lg leading-relaxed text-gray-200">
                Numer aktualnej wersji jest chwilowo niedostępny.
            </p>
        @endif
        @if ($entries === [])
            <p class="mt-5 max-w-3xl text-lg leading-relaxed text-gray-200">Szczegółowy opis zmian zostanie opublikowany wkrótce.</p>
        @elseif ($version > $newest)
            <p class="mt-5 max-w-3xl text-lg leading-relaxed text-gray-200">
                Od wersji {{ $newest }} wydano nowsze paczki. Ich szczegółowy opis zostanie opublikowany wkrótce.
            </p>
        @endif
    </div>

    @foreach ($entries as $entry)
        <article class="mt-8 rounded-xl border border-white/10 bg-vtt-panel/95 p-5 sm:p-8">
            <h2 class="text-3xl font-semibold text-white">Wersja {{ $entry['version'] }}</h2>
            <ul class="mt-4 max-w-3xl list-disc space-y-3 pl-5 text-lg leading-relaxed text-gray-200">
                @foreach ($entry['items'] as $item)
                    <li>{{ $item }}</li>
                @endforeach
            </ul>
        </article>
    @endforeach
</x-marketing-layout>
