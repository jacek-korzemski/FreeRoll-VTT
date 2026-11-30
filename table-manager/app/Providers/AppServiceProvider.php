<?php

namespace App\Providers;

use App\Services\Admin\SchemaRepair;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\ServiceProvider;
use Throwable;

class AppServiceProvider extends ServiceProvider
{
    /**
     * Register any application services.
     */
    public function register(): void
    {
        //
    }

    /**
     * Bootstrap any application services.
     */
    public function boot(): void
    {
        $this->repairTableSchema();
    }

    /**
     * FTP deploy does not run migrations. Add the table columns before a
     * request creates a table or reads its engine.
     */
    private function repairTableSchema(): void
    {
        try {
            if (! Schema::hasTable('vtt_tables')) {
                return;
            }

            app(SchemaRepair::class)->ensure();
        } catch (Throwable) {
            // Boot can run before the database file exists.
        }
    }
}
