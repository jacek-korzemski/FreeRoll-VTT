<?php

// @appgraff screen.tm-dashboard, action.tm-manage-table

namespace App\Livewire;

use App\Exceptions\TableUpdateException;
use App\Exceptions\VttSourceMissingException;
use App\Models\VttTable;
use App\Services\Mode2WidgetCatalog;
use App\Services\StorageQuota;
use App\Services\TableProvisioner;
use App\Services\TableUpdater;
use App\Services\ThemeCatalog;
use Illuminate\Support\Facades\Auth;
use Illuminate\Validation\Rule;
use Livewire\Component;

class TablesDashboard extends Component
{
    public string $name = '';

    public string $player_password = '';

    public string $gm_password = '';

    public string $language = 'pl';

    public string $color_template = 'crimson';

    public string $engine = VttTable::ENGINE_MODE_1;

    public bool $global_assets = false;

    public ?int $editingId = null;

    public string $edit_player_password = '';

    public string $edit_gm_password = '';

    public string $edit_language = 'pl';

    public string $edit_color_template = 'crimson';

    public bool $edit_global_assets = false;

    public ?int $confirmingDeleteId = null;

    public ?int $confirmingUpdateId = null;

    public bool $showThemePreview = false;

    public ?int $widgetTableId = null;

    /** @var list<array{src:string,name:string,category:string,origin:string,count:int,enabled:bool}> */
    public array $widgetRows = [];

    public string $themePreviewTarget = 'create';

    public function openThemePreview(string $target = 'create'): void
    {
        $this->themePreviewTarget = $target === 'edit' ? 'edit' : 'create';
        $this->showThemePreview = true;
        $this->confirmingDeleteId = null;
        $this->confirmingUpdateId = null;
    }

    public function closeThemePreview(): void
    {
        $this->showThemePreview = false;
    }

    public function openWidgets(int $id, Mode2WidgetCatalog $catalog): void
    {
        $table = $this->ownedTable($id);
        if (! $table->isWidgetTable()) {
            return;
        }
        $this->confirmingDeleteId = null;
        $this->confirmingUpdateId = null;
        $this->widgetTableId = $table->id;
        $this->widgetRows = $catalog->rows($table);
    }

    public function closeWidgets(): void
    {
        $this->widgetTableId = null;
        $this->widgetRows = [];
    }

    public function toggleWidget(string $src): void
    {
        foreach ($this->widgetRows as $i => $row) {
            if ($row['src'] === $src) {
                $this->widgetRows[$i]['enabled'] = ! $row['enabled'];

                return;
            }
        }
    }

    public function setAllWidgets(bool $enabled): void
    {
        foreach ($this->widgetRows as $i => $row) {
            $this->widgetRows[$i]['enabled'] = $enabled;
        }
    }

    public function saveWidgets(Mode2WidgetCatalog $catalog): void
    {
        if ($this->widgetTableId === null) {
            return;
        }
        $table = $this->ownedTable($this->widgetTableId);
        if (! $table->isWidgetTable()) {
            return;
        }
        $enabled = [];
        foreach ($this->widgetRows as $row) {
            if (! empty($row['enabled'])) {
                $enabled[] = (string) $row['src'];
            }
        }
        try {
            $catalog->saveEnabled($table, $enabled);
        } catch (\RuntimeException $e) {
            $this->addError('widgets', $e->getMessage());

            return;
        }
        $this->closeWidgets();
        session()->flash('status', 'Lista widgetów stołu została zapisana. Odśwież stronę stołu.');
    }

    public function pickColorTemplate(string $id): void
    {
        if (! in_array($id, $this->themeIds(), true)) {
            return;
        }

        if ($this->themePreviewTarget === 'edit') {
            $this->edit_color_template = $id;
        } else {
            $this->color_template = $id;
        }

        $this->showThemePreview = false;
    }

    public function createTable(TableProvisioner $provisioner): void
    {
        $validated = $this->validate($this->createRules());

        if (! $provisioner->sourceIsReady($validated['engine'])) {
            $this->addError('engine', 'Wybrany tryb stołu jest obecnie niedostępny. Spróbuj ponownie później.');

            return;
        }

        try {
            $provisioner->create(Auth::user(), $validated);
        } catch (VttSourceMissingException $e) {
            $this->addError('name', $e->getMessage());

            return;
        }

        $this->reset('name', 'player_password', 'gm_password', 'global_assets');
        $this->language = 'pl';
        $this->color_template = app(ThemeCatalog::class)->defaultId();
        session()->flash('status', 'Stół został utworzony. Możesz teraz otworzyć go lub przesłać link drużynie.');
    }

    public function startEdit(int $tableId): void
    {
        $table = $this->ownedTable($tableId);
        $this->editingId = $table->id;
        $this->edit_player_password = $table->player_password;
        $this->edit_gm_password = $table->gm_password;
        $this->edit_language = $table->language;
        $this->edit_color_template = $table->color_template ?: 'crimson';
        $this->edit_global_assets = (bool) $table->global_assets;
        $this->confirmingDeleteId = null;
        $this->confirmingUpdateId = null;
        $this->showThemePreview = false;
    }

    public function cancelEdit(): void
    {
        $this->editingId = null;
        $this->reset('edit_player_password', 'edit_gm_password', 'edit_global_assets');
        $this->edit_language = 'pl';
        $this->edit_color_template = 'crimson';
    }

    public function saveSettings(TableProvisioner $provisioner): void
    {
        $table = $this->ownedTable((int) $this->editingId);

        $validated = $this->validate([
            'edit_player_password' => $this->passwordRules(),
            'edit_gm_password' => $this->passwordRules(),
            'edit_language' => ['required', Rule::in(['en', 'pl'])],
            'edit_color_template' => ['required', Rule::in($this->themeIds())],
            'edit_global_assets' => ['boolean'],
        ]);

        $provisioner->updateSettings($table, [
            'player_password' => $validated['edit_player_password'],
            'gm_password' => $validated['edit_gm_password'],
            'language' => $validated['edit_language'],
            'color_template' => $validated['edit_color_template'],
            'global_assets' => (bool) $validated['edit_global_assets'],
        ]);

        $this->cancelEdit();
        session()->flash('status', 'Zapisano ustawienia stołu.');
    }

    public function confirmDelete(int $tableId): void
    {
        $this->ownedTable($tableId);
        $this->confirmingDeleteId = $tableId;
        $this->confirmingUpdateId = null;
        $this->editingId = null;
        $this->showThemePreview = false;
    }

    public function confirmUpdate(int $tableId): void
    {
        $this->ownedTable($tableId);
        $this->confirmingUpdateId = $tableId;
        $this->confirmingDeleteId = null;
        $this->editingId = null;
        $this->showThemePreview = false;
    }

    public function updateTable(TableUpdater $updater): void
    {
        $table = $this->ownedTable((int) $this->confirmingUpdateId);

        try {
            $updater->update($table);
        } catch (TableUpdateException|VttSourceMissingException $e) {
            $this->addError('update', $e->getMessage());

            return;
        }

        $this->confirmingUpdateId = null;
        session()->flash('status', 'Stół został zaktualizowany. Odśwież jego stronę przed rozpoczęciem dalszej gry.');
    }

    public function deleteTable(TableProvisioner $provisioner): void
    {
        $table = $this->ownedTable((int) $this->confirmingDeleteId);
        $provisioner->destroy($table);
        $this->confirmingDeleteId = null;
        session()->flash('status', 'Stół wraz z zapisanymi na nim danymi został usunięty.');
    }

    public function render(TableProvisioner $provisioner, StorageQuota $quota, TableUpdater $updater)
    {
        $user = Auth::user();
        $tables = $user->vttTables()->with('user')->latest()->get();
        $max = $user->maxTables();
        $storage = $quota->snapshotForTables($user, $tables);
        $enginesReady = [
            VttTable::ENGINE_MODE_1 => $provisioner->sourceIsReady(VttTable::ENGINE_MODE_1),
            VttTable::ENGINE_MODE_2 => $provisioner->sourceIsReady(VttTable::ENGINE_MODE_2),
        ];
        $sourceReady = $enginesReady[VttTable::ENGINE_MODE_1] || $enginesReady[VttTable::ENGINE_MODE_2];
        $versions = [];
        foreach ($tables as $table) {
            $engine = $table->engineName();
            $available = $updater->sourceVersion($engine);
            $installed = $updater->installedVersion($table);
            $versions[$table->id] = [
                'installed' => $installed,
                'available' => $available,
                'updateAvailable' => $provisioner->sourceIsReady($engine) && $available > $installed,
            ];
        }

        return view('livewire.tables-dashboard', [
            'tables' => $tables,
            'count' => $tables->count(),
            'max' => $max,
            'canCreate' => $tables->count() < $max,
            'sourceReady' => $sourceReady,
            'enginesReady' => $enginesReady,
            'sourcePath' => $provisioner->sourceRoot(),
            'colorThemes' => array_values(app(ThemeCatalog::class)->catalog()['themes']),
            'storage' => $storage,
            'versions' => $versions,
        ]);
    }

    /**
     * @return array<string, string>
     */
    protected function messages(): array
    {
        return [
            'name.required' => 'Podaj nazwę stołu.',
            'name.max' => 'Nazwa stołu może mieć maksymalnie :max znaków.',
            'player_password.required' => 'Podaj hasło gracza.',
            'player_password.min' => 'Podaj hasło gracza.',
            'player_password.max' => 'Hasło gracza może mieć maksymalnie :max znaków.',
            'player_password.not_regex' => 'Hasło gracza nie może zawierać znaków nowej linii.',
            'gm_password.required' => 'Podaj hasło Mistrza Gry.',
            'gm_password.min' => 'Podaj hasło Mistrza Gry.',
            'gm_password.max' => 'Hasło Mistrza Gry może mieć maksymalnie :max znaków.',
            'gm_password.not_regex' => 'Hasło Mistrza Gry nie może zawierać znaków nowej linii.',
            'language.required' => 'Wybierz język interfejsu stołu.',
            'language.in' => 'Wybierz język: polski lub angielski.',
            'color_template.required' => 'Wybierz szablon kolorystyczny.',
            'color_template.in' => 'Wybierz szablon kolorystyczny z listy.',
            'engine.required' => 'Wybierz tryb stołu.',
            'engine.in' => 'Wybierz tryb stołu.',
            'edit_player_password.required' => 'Podaj hasło gracza.',
            'edit_player_password.min' => 'Podaj hasło gracza.',
            'edit_player_password.max' => 'Hasło gracza może mieć maksymalnie :max znaków.',
            'edit_player_password.not_regex' => 'Hasło gracza nie może zawierać znaków nowej linii.',
            'edit_gm_password.required' => 'Podaj hasło Mistrza Gry.',
            'edit_gm_password.min' => 'Podaj hasło Mistrza Gry.',
            'edit_gm_password.max' => 'Hasło Mistrza Gry może mieć maksymalnie :max znaków.',
            'edit_gm_password.not_regex' => 'Hasło Mistrza Gry nie może zawierać znaków nowej linii.',
            'edit_language.required' => 'Wybierz język interfejsu stołu.',
            'edit_language.in' => 'Wybierz język: polski lub angielski.',
            'edit_color_template.required' => 'Wybierz szablon kolorystyczny.',
            'edit_color_template.in' => 'Wybierz szablon kolorystyczny z listy.',
        ];
    }

    /**
     * @return array<string, mixed>
     */
    private function createRules(): array
    {
        return [
            'name' => ['required', 'string', 'max:80'],
            'player_password' => $this->passwordRules(),
            'gm_password' => $this->passwordRules(),
            'language' => ['required', Rule::in(['en', 'pl'])],
            'color_template' => ['required', Rule::in($this->themeIds())],
            'engine' => ['required', Rule::in([VttTable::ENGINE_MODE_1, VttTable::ENGINE_MODE_2])],
            'global_assets' => ['boolean'],
        ];
    }

    /**
     * @return list<string>
     */
    private function themeIds(): array
    {
        $ids = app(ThemeCatalog::class)->ids();

        return $ids !== [] ? $ids : ['crimson'];
    }

    /**
     * @return list<string>
     */
    private function passwordRules(): array
    {
        return ['required', 'string', 'min:1', 'max:128', 'not_regex:/[\\r\\n]/'];
    }

    private function ownedTable(int $id): VttTable
    {
        return Auth::user()->vttTables()->with('user')->whereKey($id)->firstOrFail();
    }
}
