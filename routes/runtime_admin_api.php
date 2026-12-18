<?php

use App\Http\Controllers\Api\V1\RuntimeCoreUpdateController;
use App\Http\Controllers\Api\V1\RuntimePackageCatalogController;
use App\Http\Controllers\Api\V1\RuntimePackageInstallController;
use Illuminate\Support\Facades\Route;

Route::middleware('auth:sanctum')->group(function (): void {
    Route::get('system-update/summary', [RuntimeCoreUpdateController::class, 'summary'])
        ->middleware('role.permission:settings,module-manager');
    Route::get('system-update/overview', [RuntimeCoreUpdateController::class, 'overview'])
        ->middleware('role.permission:settings');
    Route::post('system-update/check', [RuntimeCoreUpdateController::class, 'check']);
    Route::post('system-update/auto', [RuntimeCoreUpdateController::class, 'auto']);
    Route::post('system-update/license/sync', [RuntimeCoreUpdateController::class, 'syncLicense']);
    Route::post('system-update/license/disconnect', [RuntimeCoreUpdateController::class, 'disconnectLicense']);
});

Route::middleware(['auth:sanctum', 'role.permission:module-manager'])->group(function (): void {
    Route::get('module-manager/central-catalog', RuntimePackageCatalogController::class)->name('module-manager.central-catalog');
});

Route::middleware(['auth:sanctum', 'role.permission:module-manager-manage'])
    ->post('module-manager/{slug}/central-install', RuntimePackageInstallController::class)
    ->name('module-manager.central-install');

Route::middleware(['auth:sanctum', 'role.permission:module-manager'])->group(function (): void {
    Route::get('addon-manager/central-catalog', RuntimePackageCatalogController::class)->name('addon-manager.central-catalog');
});

Route::middleware(['auth:sanctum', 'role.permission:module-manager-manage'])
    ->post('addon-manager/{slug}/central-install', RuntimePackageInstallController::class)
    ->name('addon-manager.central-install');

Route::middleware(['auth:sanctum', 'role.permission:themes'])->group(function (): void {
    Route::get('theme-manager/central-catalog', RuntimePackageCatalogController::class)->name('theme-manager.central-catalog');
});

Route::middleware(['auth:sanctum', 'role.permission:themes-manage'])
    ->post('theme-manager/{slug}/central-install', RuntimePackageInstallController::class)
    ->name('theme-manager.central-install');
