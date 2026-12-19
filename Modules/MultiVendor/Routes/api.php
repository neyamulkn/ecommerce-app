<?php

use Illuminate\Support\Facades\Route;
use Laravel\Sanctum\Http\Middleware\EnsureFrontendRequestsAreStateful;
use Modules\MultiVendor\Http\Controllers\SellerDashboardController;
use Modules\MultiVendor\Http\Controllers\SellerFinanceController;
use Modules\MultiVendor\Http\Controllers\SellerOrderController;
use Modules\MultiVendor\Http\Controllers\SellerPasswordResetController;
use Modules\MultiVendor\Http\Controllers\SellerPortalAuthController;
use Modules\MultiVendor\Http\Controllers\SellerProductController;
use Modules\MultiVendor\Http\Controllers\SellerReturnController;
use Modules\MultiVendor\Http\Controllers\SellerRoleController;
use Modules\MultiVendor\Http\Controllers\SellerShippingController;
use Modules\MultiVendor\Http\Controllers\SellerStaffController;

Route::prefix('seller')->middleware(EnsureFrontendRequestsAreStateful::class)->group(function (): void {
    Route::get('/settings', [SellerPortalAuthController::class, 'settings']);
    Route::post('/register', [SellerPortalAuthController::class, 'register'])->middleware('throttle:5,1');
    Route::post('/login', [SellerPortalAuthController::class, 'login'])->middleware('throttle:5,1');
    Route::post('/forgot-password', [SellerPasswordResetController::class, 'forgot'])->middleware('throttle:5,1');
    Route::post('/reset-password', [SellerPasswordResetController::class, 'reset'])->middleware('throttle:5,1');
    Route::post('/email/verification-notification', [SellerPortalAuthController::class, 'resendVerification'])
        ->middleware('throttle:3,1');

    Route::middleware('auth:seller')->group(function (): void {
        Route::get('/bundles/candidates', [\Modules\MultiVendor\Http\Controllers\SellerBundleController::class, 'candidates'])->middleware('seller.permission:seller-bundles-view');
        Route::get('/bundles', [\Modules\MultiVendor\Http\Controllers\SellerBundleController::class, 'index'])->middleware('seller.permission:seller-bundles-view');
        Route::post('/bundles', [\Modules\MultiVendor\Http\Controllers\SellerBundleController::class, 'store'])->middleware('seller.permission:seller-products-manage');
        Route::get('/bundles/{product}', [\Modules\MultiVendor\Http\Controllers\SellerBundleController::class, 'show'])->middleware('seller.permission:seller-bundles-view');
        Route::put('/bundles/{product}', [\Modules\MultiVendor\Http\Controllers\SellerBundleController::class, 'update'])->middleware('seller.permission:seller-products-manage');
        Route::get('/me', [SellerPortalAuthController::class, 'me']);
        Route::get('/dashboard', SellerDashboardController::class);
        Route::put('/profile', [SellerPortalAuthController::class, 'updatePreferences'])
            ->middleware('seller.permission:seller-settings-manage');
        Route::get('/shipping', [SellerShippingController::class, 'show'])
            ->middleware('seller.permission:seller-settings-view,seller-settings-manage');
        Route::put('/shipping', [SellerShippingController::class, 'update'])
            ->middleware('seller.permission:seller-settings-manage');
        Route::post('/workspace', [SellerPortalAuthController::class, 'switchWorkspace']);
        Route::post('/logout', [SellerPortalAuthController::class, 'logout']);
        Route::get('/products/categories', [SellerProductController::class, 'categories'])->middleware('seller.permission:seller-products-view');
        Route::get('/products/media', [SellerProductController::class, 'media'])->middleware('seller.permission:seller-products-view');
        Route::post('/products/media', [SellerProductController::class, 'uploadMedia'])->middleware(['seller.permission:seller-products-manage', 'throttle:30,1']);
        Route::get('/products', [SellerProductController::class, 'index'])->middleware('seller.permission:seller-products-view');
        Route::post('/products', [SellerProductController::class, 'store'])->middleware('seller.permission:seller-products-manage');
        Route::get('/products/{product}', [SellerProductController::class, 'show'])->middleware('seller.permission:seller-products-view');
        Route::put('/products/{product}', [SellerProductController::class, 'update'])->middleware('seller.permission:seller-products-manage');

        Route::get('/orders', [SellerOrderController::class, 'index'])->middleware('seller.permission:seller-orders-view');
        Route::get('/orders/{sellerOrder}', [SellerOrderController::class, 'show'])->middleware('seller.permission:seller-orders-view');
        Route::post('/orders/{sellerOrder}/cancel-items', [SellerOrderController::class, 'cancelItems'])
            ->middleware(['seller.permission:seller-orders-manage', 'throttle:10,1']);
        Route::post('/orders/{sellerOrder}/shipments', [SellerOrderController::class, 'storeShipment'])
            ->middleware('seller.permission:seller-orders-manage');
        Route::put('/orders/{sellerOrder}/shipments/{shipment}', [SellerOrderController::class, 'updateShipment'])
            ->middleware('seller.permission:seller-orders-manage');

        Route::get('/returns', [SellerReturnController::class, 'index'])->middleware('seller.permission:seller-returns-view');
        Route::get('/returns/{return}', [SellerReturnController::class, 'show'])->middleware('seller.permission:seller-returns-view');
        Route::put('/returns/{return}', [SellerReturnController::class, 'update'])->middleware('seller.permission:seller-returns-manage');

        Route::get('/finance/summary', [SellerFinanceController::class, 'summary'])->middleware('seller.permission:seller-finance-view');
        Route::get('/finance/transactions', [SellerFinanceController::class, 'transactions'])->middleware('seller.permission:seller-finance-view');
        Route::get('/finance/payouts', [SellerFinanceController::class, 'payouts'])->middleware('seller.permission:seller-finance-view');
        Route::get('/finance/payout-methods', [SellerFinanceController::class, 'methods'])->middleware('seller.permission:seller-finance-view');
        Route::post('/finance/payout-methods', [SellerFinanceController::class, 'storeMethod'])->middleware('seller.permission:seller-finance-manage');
        Route::put('/finance/payout-methods/{method}', [SellerFinanceController::class, 'updateMethod'])->middleware('seller.permission:seller-finance-manage');
        Route::delete('/finance/payout-methods/{method}', [SellerFinanceController::class, 'destroyMethod'])->middleware('seller.permission:seller-finance-manage');
        Route::post('/finance/payouts', [SellerFinanceController::class, 'requestPayout'])->middleware('seller.permission:seller-finance-manage');
        Route::put('/finance/payouts/{payout}/cancel', [SellerFinanceController::class, 'cancelPayout'])->middleware('seller.permission:seller-finance-manage');

        Route::get('/roles/options', [SellerRoleController::class, 'options'])->middleware('seller.permission:seller-staff-view,seller-staff-manage');
        Route::get('/roles/permissions', [SellerRoleController::class, 'permissions'])->middleware('seller.permission:seller-roles-view,seller-roles-manage');
        Route::get('/roles', [SellerRoleController::class, 'index'])->middleware('seller.permission:seller-roles-view');
        Route::post('/roles', [SellerRoleController::class, 'store'])->middleware('seller.permission:seller-roles-manage');
        Route::put('/roles/{role}', [SellerRoleController::class, 'update'])->middleware('seller.permission:seller-roles-manage');
        Route::delete('/roles/{role}', [SellerRoleController::class, 'destroy'])->middleware('seller.permission:seller-roles-manage');

        Route::get('/staff', [SellerStaffController::class, 'index'])->middleware('seller.permission:seller-staff-view');
        Route::post('/staff', [SellerStaffController::class, 'store'])->middleware('seller.permission:seller-staff-manage');
        Route::put('/staff/{membership}', [SellerStaffController::class, 'update'])->middleware('seller.permission:seller-staff-manage');
        Route::delete('/staff/{membership}', [SellerStaffController::class, 'destroy'])->middleware('seller.permission:seller-staff-manage');
    });
});
