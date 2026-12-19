<?php

use Addons\SteadfastCourier\Http\Controllers\SteadfastSettingController;
use Illuminate\Support\Facades\Route;

Route::prefix('steadfast-courier/settings')->group(function (): void {
    Route::get('/', [SteadfastSettingController::class, 'show'])->middleware('role.permission:steadfast-courier');
    Route::middleware('role.permission:steadfast-courier-edit')->group(function (): void {
        Route::get('/webhook', [SteadfastSettingController::class, 'webhook']);
        // Steadfast locks an account for an hour after 10 wrong keys.
        Route::put('/', [SteadfastSettingController::class, 'update'])->middleware('throttle:5,5');
        Route::delete('/', [SteadfastSettingController::class, 'destroy']);
    });
});
