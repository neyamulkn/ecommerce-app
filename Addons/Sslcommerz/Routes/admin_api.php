<?php

use Addons\Sslcommerz\Http\Controllers\SslcommerzSettingController;
use Illuminate\Support\Facades\Route;

Route::prefix('sslcommerz/settings')->group(function (): void {
    Route::get('/', [SslcommerzSettingController::class, 'show'])->middleware('role.permission:sslcommerz');
    Route::middleware('role.permission:sslcommerz-edit')->group(function (): void {
        Route::put('/', [SslcommerzSettingController::class, 'update'])->middleware('throttle:10,5');
        Route::delete('/', [SslcommerzSettingController::class, 'destroy']);
    });
});
