<?php

// @appgraff screen.tm-admin

namespace App\Livewire\Admin;

use App\Services\Admin\SchemaRepair;
use App\Services\Admin\TelemetryAggregator;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Schema;
use Livewire\Component;
use Throwable;

class Dashboard extends Component
{
    public ?string $migrateOutput = null;

    public function runMigrations(SchemaRepair $repair): void
    {
        if (session('admin_authenticated') !== true) {
            abort(403);
        }

        try {
            Artisan::call('migrate', [
                '--force' => true,
                '--path' => 'database/migrations',
            ]);
            $output = trim(Artisan::output());
            $notes = $repair->ensure();

            $parts = array_filter([
                $output !== '' ? $output : 'Brak nowych plików migracji.',
                ...$notes,
            ]);
            $this->migrateOutput = implode("\n", $parts);

            $columnOk = Schema::hasTable('vtt_tables')
                && Schema::hasColumn('vtt_tables', 'color_template');

            if ($columnOk) {
                session()->flash('admin_status', 'Baza danych została zaktualizowana, a wymagane kolumny są dostępne.');
            } else {
                session()->flash('admin_error', 'Migracje zostały uruchomione, ale w bazie nadal brakuje wymaganej kolumny. Sprawdź pliki migracji i spróbuj ponownie.');
            }
        } catch (Throwable $e) {
            $this->migrateOutput = $e->getMessage();
            session()->flash('admin_error', 'Nie udało się zaktualizować bazy danych. Szczegóły znajdziesz w komunikacie poniżej.');
        }
    }

    public function render(TelemetryAggregator $aggregator, SchemaRepair $repair)
    {
        return view('livewire.admin.dashboard', [
            'stats' => $aggregator->overview(),
            'pendingMigrations' => $this->pendingMigrationNames(),
            'schemaStatus' => $repair->columnStatus(),
        ])->layout('layouts.admin', [
            'title' => 'Przegląd',
            'heading' => 'Przegląd',
        ]);
    }

    /**
     * @return list<string>
     */
    private function pendingMigrationNames(): array
    {
        $migrator = app('migrator');
        $paths = array_values(array_unique(array_merge(
            $migrator->paths(),
            [database_path('migrations')],
        )));

        $files = $migrator->getMigrationFiles($paths);
        if (! $migrator->repositoryExists()) {
            return array_values(array_keys($files));
        }

        $pending = array_diff(array_keys($files), $migrator->getRepository()->getRan());

        return array_values($pending);
    }
}
