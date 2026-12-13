<div class="space-y-8">
    @if (session('status'))
        <x-status-banner type="success">
            {{ session('status') }}
        </x-status-banner>
    @endif

    @if (! $sourceReady)
        <x-status-banner type="warning">
            Nie można teraz utworzyć stołu, ponieważ pakiety aplikacji nie są dostępne. Skontaktuj się z administratorem serwisu.
        </x-status-banner>
    @endif

    <x-content-panel class="p-5">
        <h3 class="text-lg font-semibold text-white">Twoje stoły</h3>
        <p class="text-sm text-gray-400">{{ $count }} / {{ $max }} wykorzystane</p>
        <x-storage-meter
            class="mt-3"
            :used="$storage['userUsed']"
            :limit="$storage['userLimit']"
            :label="'Materiały (wszystkie stoły, domyślnie '.($storage['tableLimit'] / 1048576).' MB na stół)'"
        />
    </x-content-panel>

    @if ($tables->isEmpty())
        <x-content-panel class="p-5">
            <p class="text-sm text-gray-400">Nie masz jeszcze żadnego stołu. Utwórz pierwszy poniżej, aby przygotować link dla swojej drużyny.</p>
        </x-content-panel>
    @else
        <ul class="grid gap-4 lg:grid-cols-2">
            @foreach ($tables as $table)
                @php
                    $version = $versions[$table->id] ?? ['installed' => 0, 'available' => 0, 'updateAvailable' => false];
                @endphp
                <li class="rounded-xl border border-white/10 bg-vtt-panel/90 p-5 shadow-lg">
                    <div class="flex items-start justify-between gap-3">
                        <div>
                            <h4 class="text-lg font-semibold text-white">{{ $table->name }}</h4>
                            <p class="mt-1 font-mono text-xs text-gray-400 break-all">{{ $table->publicPath() }}</p>
                            <x-storage-meter
                                class="mt-3"
                                :used="$storage['tables'][$table->id] ?? 0"
                                :limit="$storage['tableLimits'][$table->id] ?? $storage['tableLimit']"
                            />
                        </div>
                        <span class="shrink-0 rounded-full bg-white/10 px-2 py-1 text-xs uppercase tracking-wide text-gray-300">
                            {{ $table->language }}
                            ·
                            {{ $table->color_template }}
                        </span>
                    </div>

                    <a href="{{ $table->publicUrl() }}" target="_blank" rel="noopener noreferrer"
                       class="mt-4 inline-flex items-center rounded-md bg-blue-600 px-3 py-2 text-sm font-semibold text-white hover:bg-blue-500">
                        Otwórz stół
                    </a>

                    @if ($editingId === $table->id)
                        <form wire:submit="saveSettings" class="mt-5 space-y-3 border-t border-white/10 pt-4">
                            <div>
                                <x-input-label for="edit_player_password_{{ $table->id }}" value="Hasło gracza" />
                                <x-text-input wire:model="edit_player_password" id="edit_player_password_{{ $table->id }}" type="text" class="mt-1 block w-full" required />
                                <x-input-error class="mt-1" :messages="$errors->get('edit_player_password')" />
                            </div>
                            <div>
                                <x-input-label for="edit_gm_password_{{ $table->id }}" value="Hasło Mistrza Gry" />
                                <x-text-input wire:model="edit_gm_password" id="edit_gm_password_{{ $table->id }}" type="text" class="mt-1 block w-full" required />
                                <x-input-error class="mt-1" :messages="$errors->get('edit_gm_password')" />
                            </div>
                            <div>
                                <x-input-label for="edit_language_{{ $table->id }}" value="Język" />
                                <select wire:model="edit_language" id="edit_language_{{ $table->id }}" class="mt-1 block w-full rounded-md border-gray-300 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-300 focus:border-indigo-500 dark:focus:border-indigo-600 focus:ring-indigo-500 dark:focus:ring-indigo-600">
                                    <option value="pl">Polski</option>
                                    <option value="en">English</option>
                                </select>
                                <x-input-error class="mt-1" :messages="$errors->get('edit_language')" />
                            </div>
                            <div>
                                <x-input-label for="edit_color_template_{{ $table->id }}" value="Szablon kolorystyczny" />
                                <div class="mt-1 flex gap-2">
                                    <select wire:model="edit_color_template" id="edit_color_template_{{ $table->id }}" class="block w-full rounded-md border-gray-300 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-300 focus:border-indigo-500 dark:focus:border-indigo-600 focus:ring-indigo-500 dark:focus:ring-indigo-600">
                                        @foreach ($colorThemes as $theme)
                                            <option value="{{ $theme['id'] }}">{{ $theme['name']['pl'] }} ({{ $theme['id'] }})</option>
                                        @endforeach
                                    </select>
                                    <button type="button" wire:click="openThemePreview('edit')" class="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-md border border-white/15 bg-white/5 text-gray-300 hover:bg-white/10 hover:text-white" title="Podgląd szablonów" aria-label="Podgląd szablonów">
                                        <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="1.5" stroke="currentColor" class="h-5 w-5">
                                            <path stroke-linecap="round" stroke-linejoin="round" d="m21 21-5.197-5.197m0 0A7.5 7.5 0 1 0 5.196 5.196a7.5 7.5 0 0 0 10.607 10.607Z" />
                                        </svg>
                                    </button>
                                </div>
                                <x-input-error class="mt-1" :messages="$errors->get('edit_color_template')" />
                            </div>
                            <label class="inline-flex items-center gap-2 text-sm text-gray-200" for="edit_global_assets_{{ $table->id }}">
                                <input wire:model="edit_global_assets" id="edit_global_assets_{{ $table->id }}" type="checkbox" class="rounded border-gray-300 dark:border-gray-700 dark:bg-gray-900 text-blue-600 shadow-sm focus:ring-blue-500 dark:focus:ring-blue-600 dark:focus:ring-offset-gray-800">
                                <span>Załącz globalne assety</span>
                            </label>
                            <div class="flex gap-2">
                                <x-success-button>Zapisz</x-success-button>
                                <x-secondary-button type="button" wire:click="cancelEdit">Anuluj</x-secondary-button>
                            </div>
                        </form>
                    @elseif ($confirmingDeleteId === $table->id)
                        <div class="mt-5 space-y-3 border-t border-white/10 pt-4">
                            <p class="text-sm text-red-300">Na pewno usunąć ten stół? Mapa, stan sesji i pliki znikną bezpowrotnie.</p>
                            <div class="flex gap-2">
                                <x-danger-button type="button" wire:click="deleteTable">Usuń stół</x-danger-button>
                                <x-secondary-button type="button" wire:click="$set('confirmingDeleteId', null)">Anuluj</x-secondary-button>
                            </div>
                        </div>
                    @elseif ($confirmingUpdateId === $table->id)
                        <div class="mt-5 space-y-3 border-t border-white/10 pt-4">
                            <p class="text-sm text-gray-200">Aktualizacja zmieni tylko aplikację stołu z wersji {{ $version['installed'] }} na {{ $version['available'] }}. Adres, hasła, stan gry, notatki w przeglądarce i przesłane pliki pozostaną bez zmian. W trakcie aktualizacji poproś uczestników, aby nie wykonywali rzutów ani nie przesuwali tokenów. Po zakończeniu odśwież stronę stołu.</p>
                            <x-input-error :messages="$errors->get('update')" />
                            <div class="flex gap-2">
                                <x-success-button type="button" wire:click="updateTable">Aktualizuj stół</x-success-button>
                                <x-secondary-button type="button" wire:click="$set('confirmingUpdateId', null)">Anuluj</x-secondary-button>
                            </div>
                        </div>
                    @else
                        <div class="mt-5 space-y-2 border-t border-white/10 pt-4 text-sm">
                            <p><span class="text-gray-400">Hasło gracza:</span> <span class="font-mono text-gray-200">{{ $table->player_password }}</span></p>
                            <p><span class="text-gray-400">Hasło MG:</span> <span class="font-mono text-gray-200">{{ $table->gm_password }}</span></p>
                            <p><span class="text-gray-400">Tryb:</span> <span class="text-gray-200">{{ $table->engineLabel() }}</span></p>
                            <p><span class="text-gray-400">Globalne assety:</span> <span class="text-gray-200">{{ $table->global_assets ? 'załączone' : 'wyłączone' }}</span></p>
                            <p class="text-gray-400">Wersja {{ $version['installed'] }}@if ($version['available'] > 0) · dostępna {{ $version['available'] }}@endif</p>
                            <div class="flex flex-wrap gap-2 pt-2">
                                <x-secondary-button type="button" wire:click="startEdit({{ $table->id }})">Zmień ustawienia</x-secondary-button>
                                @if ($table->isWidgetTable())
                                    <x-secondary-button type="button" wire:click="openWidgets({{ $table->id }})">Widgety</x-secondary-button>
                                @endif
                                @if ($version['updateAvailable'])
                                    <x-secondary-button type="button" wire:click="confirmUpdate({{ $table->id }})">Aktualizuj stół</x-secondary-button>
                                @endif
                                <x-warning-button type="button" wire:click="confirmDelete({{ $table->id }})">Usuń</x-warning-button>
                            </div>
                        </div>
                    @endif
                </li>
            @endforeach
        </ul>
    @endif

    <section class="rounded-xl border border-white/10 bg-vtt-panel/90 p-5 shadow-lg">
        <h3 class="text-lg font-semibold text-white">Nowy stół</h3>
        @if (! $canCreate)
            <p class="mt-2 text-sm text-gray-400">Wykorzystano limit {{ $max }} stołów. Aby utworzyć kolejny, usuń jeden z istniejących stołów.</p>
        @else
            <p class="mt-2 text-sm text-gray-400">Każdy stół może domyślnie przechowywać do {{ (int) ($storage['tableLimit'] / 1048576) }} MB materiałów, takich jak tokeny, mapy, tła, szablony i pliki PDF. Łączny limit konta wynosi {{ (int) ($storage['userLimit'] / 1048576) }} MB.</p>
            <form wire:submit="createTable" class="mt-4 grid gap-4 sm:grid-cols-2">
                <div class="sm:col-span-2">
                    <x-input-label for="name" value="Nazwa stołu" />
                    <x-text-input wire:model="name" id="name" type="text" class="mt-1 block w-full" required :disabled="! $sourceReady" />
                    <x-input-error class="mt-1" :messages="$errors->get('name')" />
                </div>
                <div>
                    <x-input-label for="player_password" value="Hasło gracza" />
                    <x-text-input wire:model="player_password" id="player_password" type="text" class="mt-1 block w-full" required :disabled="! $sourceReady" />
                    <x-input-error class="mt-1" :messages="$errors->get('player_password')" />
                </div>
                <div>
                    <x-input-label for="gm_password" value="Hasło Mistrza Gry" />
                    <x-text-input wire:model="gm_password" id="gm_password" type="text" class="mt-1 block w-full" required :disabled="! $sourceReady" />
                    <x-input-error class="mt-1" :messages="$errors->get('gm_password')" />
                </div>
                <div>
                    <x-input-label for="language" value="Język interfejsu stołu" />
                    <select wire:model="language" id="language" class="mt-1 block w-full rounded-md border-gray-300 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-300 focus:border-indigo-500 dark:focus:border-indigo-600 focus:ring-indigo-500 dark:focus:ring-indigo-600 disabled:cursor-not-allowed disabled:opacity-50" @disabled(! $sourceReady)>
                        <option value="pl">Polski</option>
                        <option value="en">English</option>
                    </select>
                    <x-input-error class="mt-1" :messages="$errors->get('language')" />
                </div>
                <div>
                    <x-input-label for="color_template" value="Szablon kolorystyczny" />
                    <div class="mt-1 flex gap-2">
                        <select wire:model="color_template" id="color_template" class="block w-full rounded-md border-gray-300 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-300 focus:border-indigo-500 dark:focus:border-indigo-600 focus:ring-indigo-500 dark:focus:ring-indigo-600 disabled:cursor-not-allowed disabled:opacity-50" @disabled(! $sourceReady)>
                            @foreach ($colorThemes as $theme)
                                <option value="{{ $theme['id'] }}">{{ $theme['name']['pl'] }} ({{ $theme['id'] }})</option>
                            @endforeach
                        </select>
                        <button type="button" wire:click="openThemePreview('create')" class="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-md border border-white/15 bg-white/5 text-gray-300 hover:bg-white/10 hover:text-white disabled:cursor-not-allowed disabled:opacity-50" title="Podgląd szablonów" aria-label="Podgląd szablonów" @disabled(! $sourceReady)>
                            <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="1.5" stroke="currentColor" class="h-5 w-5">
                                <path stroke-linecap="round" stroke-linejoin="round" d="m21 21-5.197-5.197m0 0A7.5 7.5 0 1 0 5.196 5.196a7.5 7.5 0 0 0 10.607 10.607Z" />
                            </svg>
                        </button>
                    </div>
                    <x-input-error class="mt-1" :messages="$errors->get('color_template')" />
                </div>
                <div class="sm:col-span-2">
                    <x-input-label value="Tryb stołu" />
                    <p class="mt-1 text-xs text-gray-400">Tego wyboru nie można później zmienić. Klasyczny stół i pulpit widgetów są osobnymi aplikacjami.</p>
                    <div class="mt-2 space-y-2">
                        <label class="flex items-start gap-2 text-sm text-gray-200" for="engine_mode_1">
                            <input wire:model="engine" id="engine_mode_1" type="radio" value="mode_1" class="mt-1 border-gray-300 dark:border-gray-700 dark:bg-gray-900 text-blue-600 shadow-sm focus:ring-blue-500 dark:focus:ring-blue-600 dark:focus:ring-offset-gray-800 disabled:cursor-not-allowed disabled:opacity-50" @disabled(! $sourceReady || ! $enginesReady['mode_1'])>
                            <span>
                                Klasyczny stół
                                @unless ($enginesReady['mode_1'])
                                    <span class="block text-xs text-gray-500">Ten tryb jest obecnie niedostępny.</span>
                                @endunless
                            </span>
                        </label>
                        <label class="flex items-start gap-2 text-sm text-gray-200" for="engine_mode_2">
                            <input wire:model="engine" id="engine_mode_2" type="radio" value="mode_2" class="mt-1 border-gray-300 dark:border-gray-700 dark:bg-gray-900 text-blue-600 shadow-sm focus:ring-blue-500 dark:focus:ring-blue-600 dark:focus:ring-offset-gray-800 disabled:cursor-not-allowed disabled:opacity-50" @disabled(! $sourceReady || ! $enginesReady['mode_2'])>
                            <span>
                                Stół z widgetami
                                @unless ($enginesReady['mode_2'])
                                    <span class="block text-xs text-gray-500">Ten tryb jest obecnie niedostępny.</span>
                                @endunless
                            </span>
                        </label>
                    </div>
                    <x-input-error class="mt-1" :messages="$errors->get('engine')" />
                </div>
                <div class="sm:col-span-2">
                    <label class="inline-flex items-center gap-2 text-sm text-gray-200" for="global_assets">
                        <input wire:model="global_assets" id="global_assets" type="checkbox" class="rounded border-gray-300 dark:border-gray-700 dark:bg-gray-900 text-blue-600 shadow-sm focus:ring-blue-500 dark:focus:ring-blue-600 dark:focus:ring-offset-gray-800 disabled:cursor-not-allowed disabled:opacity-50" @disabled(! $sourceReady)>
                        <span>Załącz globalne assety</span>
                    </label>
                    <p class="mt-1 text-xs text-gray-400">Wspólna biblioteka map, tokenów i teł. Materiały nie są kopiowane na stół, więc nie wykorzystują jego limitu miejsca.</p>
                </div>
                <div class="flex items-end">
                    <x-success-button :disabled="! $sourceReady">Utwórz stół</x-success-button>
                </div>
            </form>
        @endif
    </section>

    @if ($showThemePreview)
        <div
            class="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6"
            wire:keydown.escape.window="closeThemePreview"
            role="dialog"
            aria-modal="true"
            aria-labelledby="theme-preview-title"
        >
            <div class="absolute inset-0 bg-black/70" wire:click="closeThemePreview"></div>
            <div class="relative z-10 flex h-auto max-h-[90vh] w-full max-w-5xl flex-col overflow-hidden rounded-xl border border-white/10 bg-vtt-panel/90 shadow-2xl">
                <div class="flex shrink-0 items-start justify-between gap-4 border-b border-white/10 px-5 py-4">
                    <div>
                        <h3 id="theme-preview-title" class="text-lg font-semibold text-white">Szablony kolorystyczne</h3>
                        <p class="mt-1 text-sm text-gray-400">Kliknij wariant, żeby go wybrać.</p>
                    </div>
                    <button type="button" wire:click="closeThemePreview" class="rounded-md p-1 text-gray-400 hover:bg-white/10 hover:text-white" aria-label="Zamknij">
                        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" class="h-5 w-5">
                            <path d="M6.28 5.22a.75.75 0 0 0-1.06 1.06L8.94 10l-3.72 3.72a.75.75 0 1 0 1.06 1.06L10 11.06l3.72 3.72a.75.75 0 1 0 1.06-1.06L11.06 10l3.72-3.72a.75.75 0 0 0-1.06-1.06L10 8.94 6.28 5.22Z" />
                        </svg>
                    </button>
                </div>
                <div class="min-h-0 flex-1 overflow-y-auto overscroll-contain p-5">
                    <ul class="grid gap-4 sm:grid-cols-2">
                        @foreach ($colorThemes as $theme)
                            @php
                                $isSelected = $themePreviewTarget === 'edit'
                                    ? $edit_color_template === $theme['id']
                                    : $color_template === $theme['id'];
                            @endphp
                            <li>
                                <button
                                    type="button"
                                    wire:click="pickColorTemplate('{{ $theme['id'] }}')"
                                    class="group w-full overflow-hidden rounded-lg border text-left transition {{ $isSelected ? 'border-blue-500 ring-1 ring-blue-500' : 'border-white/10 hover:border-white/25' }}"
                                >
                                    @if (! empty($theme['preview']))
                                        <img src="{{ $theme['preview'] }}" alt="{{ $theme['name']['pl'] }}" class="aspect-video w-full object-cover object-top bg-black">
                                    @else
                                        <div class="flex aspect-video items-center justify-center bg-black/40 text-sm text-gray-500">Brak podglądu</div>
                                    @endif
                                    <div class="flex items-center justify-between gap-2 px-3 py-2">
                                        <span class="text-sm font-medium text-white">{{ $theme['name']['pl'] }}</span>
                                        <span class="font-mono text-xs uppercase text-gray-400">{{ $theme['id'] }}</span>
                                    </div>
                                </button>
                            </li>
                        @endforeach
                    </ul>
                </div>
            </div>
        </div>
    @endif

    @if ($widgetTableId)
        <div
            class="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6"
            wire:keydown.escape.window="closeWidgets"
            role="dialog"
            aria-modal="true"
            aria-labelledby="widget-list-title"
        >
            <div class="absolute inset-0 bg-black/70" wire:click="closeWidgets"></div>
            <div class="relative z-10 flex h-auto max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-xl border border-white/10 bg-vtt-panel/90 shadow-2xl">
                <div class="flex shrink-0 items-start justify-between gap-4 border-b border-white/10 px-5 py-4">
                    <div>
                        <h3 id="widget-list-title" class="text-lg font-semibold text-white">Widgety stołu</h3>
                        <p class="mt-1 text-sm text-gray-400">Odznacz typ, którego nie potrzebujesz. Postawione kopie znikną ze stołu, ale ich dane zostaną. Ponowne zaznaczenie je przywraca.</p>
                    </div>
                    <button type="button" wire:click="closeWidgets" class="rounded-md p-1 text-gray-400 hover:bg-white/10 hover:text-white" aria-label="Zamknij">
                        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" class="h-5 w-5">
                            <path d="M6.28 5.22a.75.75 0 0 0-1.06 1.06L8.94 10l-3.72 3.72a.75.75 0 1 0 1.06 1.06L10 11.06l3.72 3.72a.75.75 0 1 0 1.06-1.06L11.06 10l3.72-3.72a.75.75 0 0 0-1.06-1.06L10 8.94 6.28 5.22Z" />
                        </svg>
                    </button>
                </div>
                <div class="flex shrink-0 gap-2 border-b border-white/10 px-5 py-3">
                    <x-secondary-button type="button" wire:click="setAllWidgets(true)">Zaznacz wszystkie</x-secondary-button>
                    <x-secondary-button type="button" wire:click="setAllWidgets(false)">Odznacz wszystkie</x-secondary-button>
                </div>
                <div class="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-3">
                    <x-input-error :messages="$errors->get('widgets')" />
                    @if ($widgetRows === [])
                        <p class="text-sm text-gray-400">Ten stół nie ma jeszcze plików widgetów.</p>
                    @else
                        <ul class="divide-y divide-white/10">
                            @foreach ($widgetRows as $row)
                                <li class="flex items-start gap-3 py-3">
                                    <input
                                        type="checkbox"
                                        class="mt-1 rounded border-gray-300 dark:border-gray-700 dark:bg-gray-900 text-blue-600 shadow-sm focus:ring-blue-500"
                                        @checked($row['enabled'])
                                        wire:click="toggleWidget('{{ $row['src'] }}')"
                                    >
                                    <div class="min-w-0">
                                        <p class="text-sm font-medium text-white">{{ $row['name'] }}</p>
                                        <p class="text-xs text-gray-400">{{ $row['category'] }} · {{ $row['origin'] }}@if ($row['count'] > 0) · na stole: {{ $row['count'] }}@endif</p>
                                    </div>
                                </li>
                            @endforeach
                        </ul>
                    @endif
                </div>
                <div class="flex shrink-0 justify-end gap-2 border-t border-white/10 px-5 py-4">
                    <x-secondary-button type="button" wire:click="closeWidgets">Anuluj</x-secondary-button>
                    <x-success-button type="button" wire:click="saveWidgets">Zapisz</x-success-button>
                </div>
            </div>
        </div>
    @endif
</div>
