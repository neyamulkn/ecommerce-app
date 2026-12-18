<?php

use Addons\EcommerceB2BWholesale\Http\Controllers\B2BCustomerController;
use Addons\EcommerceB2BWholesale\Http\Controllers\B2BCustomerGroupController;
use Addons\EcommerceB2BWholesale\Http\Controllers\B2BPricingRuleController;
use Addons\EcommerceB2BWholesale\Http\Controllers\B2BWholesaleApplicationController;
use Addons\EcommerceB2BWholesale\Http\Controllers\B2BWholesaleAvailabilityController;
use Addons\EcommerceB2BWholesale\Http\Controllers\B2BWholesaleSettingController;
use Illuminate\Support\Facades\Route;

Route::get('ecommerce-b2b-wholesale/availability', B2BWholesaleAvailabilityController::class);

Route::prefix('ecommerce-b2b-wholesale/applications')->group(function (): void {
    Route::get('options', [B2BWholesaleApplicationController::class, 'options'])->middleware('role.permission:ecommerce-b2b-wholesale-applications');
    Route::get('/', [B2BWholesaleApplicationController::class, 'index'])->middleware('role.permission:ecommerce-b2b-wholesale-applications');
    Route::get('{application}', [B2BWholesaleApplicationController::class, 'show'])->middleware('role.permission:ecommerce-b2b-wholesale-applications');
    Route::put('{application}/review', [B2BWholesaleApplicationController::class, 'review'])->middleware('role.permission:ecommerce-b2b-wholesale-applications-review');
    Route::get('{application}/documents/{document}', [B2BWholesaleApplicationController::class, 'document'])->middleware('role.permission:ecommerce-b2b-wholesale-applications');
});

Route::prefix('ecommerce-b2b-wholesale/settings')->group(function (): void {
    Route::get('/', [B2BWholesaleSettingController::class, 'show'])->middleware('role.permission:ecommerce-b2b-wholesale-settings');
    Route::put('/', [B2BWholesaleSettingController::class, 'update'])->middleware('role.permission:ecommerce-b2b-wholesale-settings-edit');
});

Route::prefix('ecommerce-b2b-wholesale/customers')->group(function (): void {
    Route::get('options', [B2BCustomerController::class, 'options'])->middleware('role.permission:ecommerce-b2b-wholesale-customers');
    Route::get('/', [B2BCustomerController::class, 'index'])->middleware('role.permission:ecommerce-b2b-wholesale-customers');
    Route::post('/', [B2BCustomerController::class, 'store'])->middleware('role.permission:ecommerce-b2b-wholesale-customers-create');
    Route::get('{profile}', [B2BCustomerController::class, 'show'])->middleware('role.permission:ecommerce-b2b-wholesale-customers');
    Route::put('{profile}', [B2BCustomerController::class, 'update'])->middleware('role.permission:ecommerce-b2b-wholesale-customers-edit');
    Route::delete('{profile}', [B2BCustomerController::class, 'destroy'])->middleware('role.permission:ecommerce-b2b-wholesale-customers-delete');
});

Route::prefix('ecommerce-b2b-wholesale/groups')->group(function (): void {
    Route::get('customer-options', [B2BCustomerGroupController::class, 'customerOptions'])->middleware('role.permission:ecommerce-b2b-wholesale-groups');
    Route::get('meta', [B2BCustomerGroupController::class, 'meta'])->middleware('role.permission:ecommerce-b2b-wholesale-groups');
    Route::post('preview', [B2BCustomerGroupController::class, 'preview'])->middleware('role.permission:ecommerce-b2b-wholesale-groups');
    Route::get('/', [B2BCustomerGroupController::class, 'index'])->middleware('role.permission:ecommerce-b2b-wholesale-groups');
    Route::post('/', [B2BCustomerGroupController::class, 'store'])->middleware('role.permission:ecommerce-b2b-wholesale-groups-create');
    Route::get('{group}', [B2BCustomerGroupController::class, 'show'])->middleware('role.permission:ecommerce-b2b-wholesale-groups');
    Route::put('{group}', [B2BCustomerGroupController::class, 'update'])->middleware('role.permission:ecommerce-b2b-wholesale-groups-edit');
    Route::delete('{group}', [B2BCustomerGroupController::class, 'destroy'])->middleware('role.permission:ecommerce-b2b-wholesale-groups-delete');
});

Route::prefix('ecommerce-b2b-wholesale/pricing-rules')->group(function (): void {
    Route::get('options', [B2BPricingRuleController::class, 'options'])->middleware('role.permission:ecommerce-b2b-wholesale-pricing');
    Route::get('applicable', [B2BPricingRuleController::class, 'applicable']);
    Route::get('/', [B2BPricingRuleController::class, 'index'])->middleware('role.permission:ecommerce-b2b-wholesale-pricing');
    Route::post('/', [B2BPricingRuleController::class, 'store'])->middleware('role.permission:ecommerce-b2b-wholesale-pricing-create');
    Route::get('{pricingRule}', [B2BPricingRuleController::class, 'show'])->middleware('role.permission:ecommerce-b2b-wholesale-pricing');
    Route::put('{pricingRule}', [B2BPricingRuleController::class, 'update'])->middleware('role.permission:ecommerce-b2b-wholesale-pricing-edit');
    Route::delete('{pricingRule}', [B2BPricingRuleController::class, 'destroy'])->middleware('role.permission:ecommerce-b2b-wholesale-pricing-delete');
});
