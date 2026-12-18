<?php

use Addons\DocumentIntelligence\Http\Controllers\OcrDashboardController;
use Addons\DocumentIntelligence\Http\Controllers\OcrProviderController;
use Addons\DocumentIntelligence\Http\Controllers\OcrScanController;
use Addons\DocumentIntelligence\Http\Controllers\OcrSettingController;
use Illuminate\Support\Facades\Route;

Route::prefix('document-intelligence')->group(function (): void {
    Route::get('dashboard', [OcrDashboardController::class, 'index']);
    Route::get('document-types', [OcrScanController::class, 'documentTypes']);
    Route::post('scan', [OcrScanController::class, 'store']);
    Route::get('scans', [OcrScanController::class, 'index']);
    Route::get('scans/{scan}', [OcrScanController::class, 'show']);
    Route::post('scans/{scan}/review', [OcrScanController::class, 'review']);

    Route::prefix('providers')->group(function (): void {
        Route::get('/', [OcrProviderController::class, 'index']);
        Route::post('test', [OcrProviderController::class, 'test']);
    });

    Route::prefix('settings')->group(function (): void {
        Route::get('/', [OcrSettingController::class, 'show'])->middleware('role.permission:document-intelligence-settings');
        Route::put('/', [OcrSettingController::class, 'update'])->middleware('role.permission:document-intelligence-settings-edit');
    });
});
