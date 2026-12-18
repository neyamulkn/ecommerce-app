<?php

use Illuminate\Support\Facades\Route;
use Laravel\Sanctum\Http\Middleware\EnsureFrontendRequestsAreStateful;
use Modules\OffersPromotions\Http\Controllers\OfferStorefrontController;
use Modules\OffersPromotions\Http\Controllers\Seller\SellerCampaignController;

Route::prefix('offers')->name('offers-promotions.storefront.')->group(function (): void {
    Route::get('/', [OfferStorefrontController::class, 'index'])
        ->middleware('throttle:120,1')
        ->name('index');
    Route::get('/{slug}/items', [OfferStorefrontController::class, 'items'])
        ->middleware('throttle:120,1')
        ->name('items');
    Route::get('/{slug}', [OfferStorefrontController::class, 'show'])
        ->middleware('throttle:120,1')
        ->name('show');
});

Route::prefix('seller/offers-promotions')
    ->middleware([EnsureFrontendRequestsAreStateful::class, 'auth:seller'])
    ->group(function (): void {
        Route::get('/overview', [SellerCampaignController::class, 'overview'])
            ->middleware('seller.permission:seller-offers-view,seller-promotions-view,seller-coupons-view,seller-marketplace-campaigns-view');
        Route::get('/offers/metadata', [SellerCampaignController::class, 'offerMetadata'])
            ->middleware('seller.permission:seller-offers-view');
        Route::get('/offers', [SellerCampaignController::class, 'offers'])
            ->middleware('seller.permission:seller-offers-view');
        Route::post('/offers', [SellerCampaignController::class, 'storeOffer'])
            ->middleware('seller.permission:seller-offers-manage');
        Route::get('/offers/{offer}/items', [SellerCampaignController::class, 'offerItems'])
            ->middleware('seller.permission:seller-offers-view');
        Route::post('/offers/{offer}/items', [SellerCampaignController::class, 'saveOfferItem'])
            ->middleware('seller.permission:seller-offers-manage');
        Route::delete('/offers/{offer}/items/{item}', [SellerCampaignController::class, 'destroyOfferItem'])
            ->middleware('seller.permission:seller-offers-manage');
        Route::get('/offers/{offer}', [SellerCampaignController::class, 'showOffer'])
            ->middleware('seller.permission:seller-offers-view');
        Route::put('/offers/{offer}', [SellerCampaignController::class, 'updateOffer'])
            ->middleware('seller.permission:seller-offers-manage');
        Route::patch('/offers/{offer}/status', [SellerCampaignController::class, 'updateOfferStatus'])
            ->middleware('seller.permission:seller-offers-manage');
        Route::delete('/offers/{offer}', [SellerCampaignController::class, 'destroyOffer'])
            ->middleware('seller.permission:seller-offers-manage');
        Route::get('/coupons', [SellerCampaignController::class, 'coupons'])
            ->middleware('seller.permission:seller-coupons-view');
        Route::post('/coupons/product-records', [SellerCampaignController::class, 'couponProductRecords'])
            ->middleware('seller.permission:seller-coupons-view');
        Route::get('/coupons/category-options', [SellerCampaignController::class, 'couponCategoryOptions'])
            ->middleware('seller.permission:seller-coupons-view');
        Route::post('/coupons', [SellerCampaignController::class, 'storeCoupon'])
            ->middleware('seller.permission:seller-coupons-manage');
        Route::get('/coupons/{coupon}', [SellerCampaignController::class, 'showCoupon'])
            ->middleware('seller.permission:seller-coupons-view');
        Route::put('/coupons/{coupon}', [SellerCampaignController::class, 'updateCoupon'])
            ->middleware('seller.permission:seller-coupons-manage');
        Route::patch('/coupons/{coupon}/status', [SellerCampaignController::class, 'updateCouponStatus'])
            ->middleware('seller.permission:seller-coupons-manage');
        Route::delete('/coupons/{coupon}', [SellerCampaignController::class, 'destroyCoupon'])
            ->middleware('seller.permission:seller-coupons-manage');
        Route::get('/marketplace', [SellerCampaignController::class, 'marketplace'])
            ->middleware('seller.permission:seller-marketplace-campaigns-view');
        Route::get('/marketplace/{offer}/items', [SellerCampaignController::class, 'marketplaceItems'])
            ->middleware('seller.permission:seller-marketplace-campaigns-view');
        Route::get('/product-options', [SellerCampaignController::class, 'productOptions'])
            ->middleware('seller.permission:seller-marketplace-campaigns-participate,seller-offers-manage');
        Route::post('/marketplace/{offer}/items', [SellerCampaignController::class, 'submit'])
            ->middleware('seller.permission:seller-marketplace-campaigns-participate');
    });
