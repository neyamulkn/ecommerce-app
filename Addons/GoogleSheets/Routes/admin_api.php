<?php

use Addons\GoogleSheets\Http\Controllers\GoogleSheetConnectionController;
use Addons\GoogleSheets\Http\Controllers\GoogleSheetSubmissionController;
use Illuminate\Support\Facades\Route;

Route::prefix('google-sheets')->group(function (): void {
    Route::get('meta', [GoogleSheetConnectionController::class, 'meta'])->middleware('role.permission:google-sheets');

    Route::prefix('connections')->group(function (): void {
        Route::get('/', [GoogleSheetConnectionController::class, 'index'])->middleware('role.permission:google-sheets');
        Route::post('/', [GoogleSheetConnectionController::class, 'store'])->middleware('role.permission:google-sheets-create');
        Route::get('{connection}', [GoogleSheetConnectionController::class, 'show'])->middleware('role.permission:google-sheets');
        Route::put('{connection}', [GoogleSheetConnectionController::class, 'update'])->middleware('role.permission:google-sheets-edit');
        Route::delete('{connection}', [GoogleSheetConnectionController::class, 'destroy'])->middleware('role.permission:google-sheets-delete');
        Route::get('{connection}/setup', [GoogleSheetConnectionController::class, 'setup'])->middleware('role.permission:google-sheets-edit');
        Route::post('{connection}/regenerate-secret', [GoogleSheetConnectionController::class, 'regenerateSecret'])->middleware('role.permission:google-sheets-edit');
    });

    Route::prefix('submissions')->group(function (): void {
        Route::get('/', [GoogleSheetSubmissionController::class, 'index'])->middleware('role.permission:google-sheets');
        Route::post('{submission}/retry', [GoogleSheetSubmissionController::class, 'retry'])->middleware('role.permission:google-sheets-edit');
    });
});
