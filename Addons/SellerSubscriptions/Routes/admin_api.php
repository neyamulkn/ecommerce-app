<?php

use Addons\SellerSubscriptions\Http\Controllers\SellerSubscriptionController;
use Addons\SellerSubscriptions\Http\Controllers\SellerSubscriptionPlanController;
use Illuminate\Support\Facades\Route;

Route::prefix('seller-subscriptions')->group(function (): void {
    Route::get('/plans', [SellerSubscriptionPlanController::class, 'index'])
        ->middleware('role.permission:seller-subscriptions');
    Route::post('/plans', [SellerSubscriptionPlanController::class, 'store'])
        ->middleware('role.permission:seller-subscriptions-plans-manage');
    Route::put('/plans/{plan}', [SellerSubscriptionPlanController::class, 'update'])
        ->middleware('role.permission:seller-subscriptions-plans-manage');
    Route::delete('/plans/{plan}', [SellerSubscriptionPlanController::class, 'destroy'])
        ->middleware('role.permission:seller-subscriptions-plans-manage');

    Route::get('/subscriptions', [SellerSubscriptionController::class, 'index'])
        ->middleware('role.permission:seller-subscriptions');
    Route::post('/subscriptions', [SellerSubscriptionController::class, 'store'])
        ->middleware('role.permission:seller-subscriptions-manage');
    Route::put('/subscriptions/{subscription}/cancel', [SellerSubscriptionController::class, 'cancel'])
        ->middleware('role.permission:seller-subscriptions-manage');
    Route::get('/seller-options', [SellerSubscriptionController::class, 'sellerOptions'])
        ->middleware('role.permission:seller-subscriptions');
    Route::get('/plan-options', [SellerSubscriptionController::class, 'planOptions'])
        ->middleware('role.permission:seller-subscriptions');
});
