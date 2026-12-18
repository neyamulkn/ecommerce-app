<?php

use App\Http\Controllers\InstallationController;
use Illuminate\Support\Facades\Route;

Route::prefix('install')->group(function (): void {
    Route::get('/{step?}', [InstallationController::class, 'show'])
        ->whereIn('step', ['welcome', 'requirements', 'authority', 'configuration', 'administrator', 'complete'])
        ->name('install.show');
    Route::post('/authority', [InstallationController::class, 'activate'])
        ->middleware('throttle:installer-activation')
        ->name('install.activate');
    Route::post('/configuration', [InstallationController::class, 'configure'])
        ->middleware('throttle:10,1')
        ->name('install.configure');
    Route::post('/finalize', [InstallationController::class, 'finalize'])
        ->middleware('throttle:10,1')
        ->name('install.finalize');
});
