<?php

// @appgraff screen.tm-public

use App\Http\Controllers\AdminDownloadController;
use App\Http\Controllers\AdminLoginController;
use App\Http\Controllers\SeoController;
use App\Http\Middleware\ShowMarketingHome;
use App\Livewire\Admin\Analytics;
use App\Livewire\Admin\Dashboard;
use App\Livewire\Admin\FilesIndex;
use App\Livewire\Admin\TableShow;
use App\Livewire\Admin\TablesIndex;
use Illuminate\Support\Facades\Route;
use Livewire\Volt\Volt;

Volt::route('/', 'pages.auth.login')
    ->middleware([ShowMarketingHome::class, 'guest'])
    ->name('home');

Route::get('/jak-grac', [SeoController::class, 'tutorial'])->name('tutorial');
Route::get('/widgety', [SeoController::class, 'widgets'])->name('widgets');
Route::get('/karty-postaci', [SeoController::class, 'sheets'])->name('sheets');
Route::get('/changelog', [SeoController::class, 'changelog'])->name('changelog');
Route::get('/robots.txt', [SeoController::class, 'robots'])->name('robots');
Route::get('/sitemap.xml', [SeoController::class, 'sitemap'])->name('sitemap');

Route::view('dashboard', 'dashboard')
    ->middleware(['auth'])
    ->name('dashboard');

Route::view('profile', 'profile')
    ->middleware(['auth'])
    ->name('profile');

Route::prefix('admin')->name('admin.')->group(function () {
    Route::middleware('admin.guest')->group(function () {
        Route::get('login', [AdminLoginController::class, 'create'])->name('login');
        Route::post('login', [AdminLoginController::class, 'store'])->middleware('throttle:8,1')->name('login.store');
    });

    Route::post('logout', [AdminLoginController::class, 'destroy'])->middleware('admin.auth')->name('logout');

    Route::middleware('admin.auth')->group(function () {
        Route::get('/', Dashboard::class)->name('dashboard');
        Route::get('tables', TablesIndex::class)->name('tables');
        Route::get('tables/{table}', TableShow::class)->name('tables.show');
        Route::get('files', FilesIndex::class)->name('files');
        Route::get('analytics', Analytics::class)->name('analytics');
        Route::get('tables/{table}/download/{kind}', [AdminDownloadController::class, 'json'])
            ->whereIn('kind', ['state', 'rolls'])
            ->name('download.json');
        Route::get('tables/{table}/asset', [AdminDownloadController::class, 'asset'])->name('download.asset');
    });
});

require __DIR__.'/auth.php';
