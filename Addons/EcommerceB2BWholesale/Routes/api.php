<?php

use Addons\EcommerceB2BWholesale\Http\Controllers\PublicB2BWholesaleApplicationController;
use Addons\EcommerceB2BWholesale\Http\Controllers\SellerB2BProductFormController;
use Illuminate\Support\Facades\Route;
use Laravel\Sanctum\Http\Middleware\EnsureFrontendRequestsAreStateful;

Route::get('ecommerce-b2b-wholesale/application/availability', [PublicB2BWholesaleApplicationController::class, 'availability'])
    ->middleware('throttle:60,1');

Route::get('seller/b2b-wholesale/product-form', SellerB2BProductFormController::class)
    ->middleware([EnsureFrontendRequestsAreStateful::class, 'auth:seller']);

Route::middleware(['auth:sanctum', 'throttle:30,1'])
    ->prefix('ecommerce-b2b-wholesale/application')
    ->group(function (): void {
        Route::get('/', [PublicB2BWholesaleApplicationController::class, 'show']);
        Route::post('/', [PublicB2BWholesaleApplicationController::class, 'store'])->middleware('throttle:5,1');
        Route::post('{application}/withdraw', [PublicB2BWholesaleApplicationController::class, 'withdraw']);
        Route::get('{application}/documents/{document}', [PublicB2BWholesaleApplicationController::class, 'document']);
    });
