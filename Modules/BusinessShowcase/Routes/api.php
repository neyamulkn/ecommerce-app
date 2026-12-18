<?php

use Illuminate\Support\Facades\Route;
use Modules\BusinessShowcase\Http\Controllers\BusinessShowcaseCatalogController;
use Modules\BusinessShowcase\Http\Controllers\BusinessShowcaseClientCatalogController;
use Modules\BusinessShowcase\Http\Controllers\BusinessShowcaseProjectCatalogController;
use Modules\BusinessShowcase\Http\Controllers\BusinessShowcaseServiceCatalogController;

Route::prefix('business-showcase')->group(function (): void {
    Route::get('/categories', [BusinessShowcaseCatalogController::class, 'categories'])
        ->middleware('throttle:120,1');
    Route::get('/clients', [BusinessShowcaseClientCatalogController::class, 'index'])
        ->name('business-showcase.clients.index');
    Route::get('/products', [BusinessShowcaseCatalogController::class, 'index'])
        ->name('business-showcase.products.index');
    Route::get('/products/{slug}', [BusinessShowcaseCatalogController::class, 'show'])
        ->where('slug', '[A-Za-z0-9-]+')
        ->name('business-showcase.products.show');
    Route::get('/products/{slug}/reviews', [BusinessShowcaseCatalogController::class, 'productReviews'])
        ->where('slug', '[A-Za-z0-9-]+')
        ->name('business-showcase.products.reviews.index');
    Route::post('/products/{slug}/reviews', [BusinessShowcaseCatalogController::class, 'review'])
        ->where('slug', '[A-Za-z0-9-]+')
        ->middleware('throttle:5,1')
        ->name('business-showcase.products.reviews.store');
    Route::get('/projects', [BusinessShowcaseProjectCatalogController::class, 'index'])
        ->name('business-showcase.projects.index');
    Route::get('/projects/{slug}', [BusinessShowcaseProjectCatalogController::class, 'show'])
        ->where('slug', '[A-Za-z0-9-]+')
        ->name('business-showcase.projects.show');
    Route::get('/services', [BusinessShowcaseServiceCatalogController::class, 'index'])
        ->name('business-showcase.services.index');
    Route::get('/services/{slug}', [BusinessShowcaseServiceCatalogController::class, 'show'])
        ->where('slug', '[A-Za-z0-9-]+')
        ->name('business-showcase.services.show');
});
