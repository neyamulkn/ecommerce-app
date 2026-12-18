<?php

use Illuminate\Support\Facades\Route;
use Modules\OffersPromotions\Http\Controllers\Admin\OfferController;
use Modules\OffersPromotions\Http\Controllers\Admin\OfferItemController;
use Modules\OffersPromotions\Http\Controllers\Admin\OffersPromotionsDashboardController;

Route::prefix('offers-promotions')
    ->group(function (): void {
        Route::get('/overview', OffersPromotionsDashboardController::class)
            ->middleware('role.permission:offers-promotions-dashboard');
        Route::get('/offers/metadata', [OfferController::class, 'metadata'])
            ->middleware('role.permission:offers-promotions-offers');
        Route::get('/offers/options', [OfferController::class, 'options'])
            ->middleware('role.permission:offers-promotions-offers');
        Route::post('/offers/target-options', [OfferController::class, 'targetOptions'])
            ->middleware('role.permission:offers-promotions-offers');
        Route::post('/offers/target-records', [OfferController::class, 'targetRecords'])
            ->middleware('role.permission:offers-promotions-offers');
        Route::get('/offers', [OfferController::class, 'index'])
            ->middleware('role.permission:offers-promotions-offers');
        Route::post('/offers', [OfferController::class, 'store'])
            ->middleware('role.permission:offers-promotions-offers-create');
        Route::get('/offers/{offer}/product-options', [OfferItemController::class, 'productOptions'])
            ->middleware('role.permission:offers-promotions-offers-edit');
        Route::get('/offers/{offer}/items', [OfferItemController::class, 'index'])
            ->middleware('role.permission:offers-promotions-offers');
        Route::get('/offers/{offer}/usages', [OfferController::class, 'usages'])
            ->middleware('role.permission:offers-promotions-offers');
        Route::get('/offers/{offer}/sellers', [OfferController::class, 'sellers'])
            ->middleware('role.permission:offers-promotions-offers');
        Route::get('/offers/{offer}/summary', [OfferController::class, 'summary'])
            ->middleware('role.permission:offers-promotions-offers');
        Route::post('/offers/{offer}/items', [OfferItemController::class, 'store'])
            ->middleware('role.permission:offers-promotions-offers-edit');
        Route::post('/offers/{offer}/items/bulk', [OfferItemController::class, 'storeMany'])
            ->middleware('role.permission:offers-promotions-offers-edit');
        Route::patch('/offers/{offer}/items/bulk-status', [OfferItemController::class, 'bulkStatus'])
            ->middleware('role.permission:offers-promotions-offers-edit');
        Route::post('/offers/{offer}/items/bulk-remove', [OfferItemController::class, 'bulkRemove'])
            ->middleware('role.permission:offers-promotions-offers-edit');
        Route::patch('/offers/{offer}/items/{item}/status', [OfferItemController::class, 'review'])
            ->middleware('role.permission:offers-promotions-offers-edit');
        Route::post('/offers/{offer}/product-options/bulk', [OfferItemController::class, 'productOptionsMany'])
            ->middleware('role.permission:offers-promotions-offers-edit');
        Route::delete('/offers/{offer}/items/{item}', [OfferItemController::class, 'destroy'])
            ->middleware('role.permission:offers-promotions-offers-edit');
        Route::get('/offers/{offer}', [OfferController::class, 'show'])
            ->middleware('role.permission:offers-promotions-offers');
        Route::put('/offers/{offer}', [OfferController::class, 'update'])
            ->middleware('role.permission:offers-promotions-offers-edit');
        Route::patch('/offers/{offer}/status', [OfferController::class, 'updateStatus'])
            ->middleware('role.permission:offers-promotions-offers-edit');
        Route::delete('/offers/{offer}', [OfferController::class, 'destroy'])
            ->middleware('role.permission:offers-promotions-offers-delete');
    });
