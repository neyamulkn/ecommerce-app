<?php

use Illuminate\Support\Facades\Route;
use Modules\MultiVendor\Http\Controllers\Admin\SellerController;
use Modules\MultiVendor\Http\Controllers\Admin\SellerFinanceController;
use Modules\MultiVendor\Http\Controllers\Admin\SellerProfileController;
use Modules\MultiVendor\Http\Controllers\Admin\SellerPortalSettingsController;

Route::get('/multi-vendor/portal-settings', [SellerPortalSettingsController::class, 'show'])
    ->middleware('role.permission:multi-vendor-settings');
Route::put('/multi-vendor/portal-settings', [SellerPortalSettingsController::class, 'update'])
    ->middleware('role.permission:multi-vendor-settings-edit');

Route::prefix('multi-vendor/finance')->group(function (): void {
    Route::get('/summary', [SellerFinanceController::class, 'summary'])->middleware('role.permission:multi-vendor-finance');
    Route::get('/payouts', [SellerFinanceController::class, 'payouts'])->middleware('role.permission:multi-vendor-finance');
    Route::put('/payouts/{payout}', [SellerFinanceController::class, 'updatePayout'])->middleware('role.permission:multi-vendor-payouts-manage');
    Route::get('/commission-rules', [SellerFinanceController::class, 'rules'])->middleware('role.permission:multi-vendor-finance');
    Route::post('/commission-rules', [SellerFinanceController::class, 'storeRule'])->middleware('role.permission:multi-vendor-commissions-manage');
    Route::put('/commission-rules/{rule}', [SellerFinanceController::class, 'updateRule'])->middleware('role.permission:multi-vendor-commissions-manage');
    Route::delete('/commission-rules/{rule}', [SellerFinanceController::class, 'destroyRule'])->middleware('role.permission:multi-vendor-commissions-manage');
    Route::get('/options', [SellerFinanceController::class, 'options'])->middleware('role.permission:multi-vendor-finance');
});

Route::prefix('multi-vendor')
    ->group(function (): void {
        Route::get('/sellers/options', [SellerController::class, 'options'])
            ->middleware('role.permission:ecommerce-products');
        Route::get('/sellers/user-options', [SellerController::class, 'userOptions'])
            ->middleware('role.permission:multi-vendor-sellers');
        Route::get('/sellers', [SellerController::class, 'index'])
            ->middleware('role.permission:multi-vendor-sellers');
        Route::get('/sellers/{seller}/products', [SellerProfileController::class, 'products'])
            ->middleware('role.permission:ecommerce-products');
        Route::get('/sellers/{seller}/orders', [SellerProfileController::class, 'orders'])
            ->middleware('role.permission:ecommerce-orders');
        Route::get('/sellers/{seller}/finance-summary', [SellerProfileController::class, 'financeSummary'])
            ->middleware('role.permission:multi-vendor-finance');
        Route::get('/sellers/{seller}/transactions', [SellerProfileController::class, 'transactions'])
            ->middleware('role.permission:multi-vendor-finance');
        Route::get('/sellers/{seller}/payouts', [SellerProfileController::class, 'payouts'])
            ->middleware('role.permission:multi-vendor-finance');
        Route::post('/sellers', [SellerController::class, 'store'])
            ->middleware('role.permission:multi-vendor-sellers-create');
        Route::get('/sellers/{seller}', [SellerController::class, 'show'])
            ->middleware('role.permission:multi-vendor-sellers');
        Route::put('/sellers/{seller}', [SellerController::class, 'update'])
            ->middleware('role.permission:multi-vendor-sellers-edit');
        Route::post('/sellers/{seller}/approve', [SellerController::class, 'approve'])
            ->middleware('role.permission:multi-vendor-sellers-edit');
        Route::delete('/sellers/{seller}', [SellerController::class, 'destroy'])
            ->middleware('role.permission:multi-vendor-sellers-delete');
    });
