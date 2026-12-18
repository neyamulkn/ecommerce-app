<?php

use Illuminate\Support\Facades\Route;
use Modules\BusinessShowcase\Http\Controllers\BusinessShowcaseProductPageController;
use Modules\BusinessShowcase\Http\Controllers\BusinessShowcaseProjectPageController;
use Modules\BusinessShowcase\Http\Controllers\BusinessShowcaseServicePageController;

Route::get('/products/{slug}', BusinessShowcaseProductPageController::class)
    ->where('slug', '[A-Za-z0-9-]+')
    ->name('business-showcase.product-page');

Route::get('/projects/{slug}', BusinessShowcaseProjectPageController::class)
    ->where('slug', '[A-Za-z0-9-]+')
    ->name('business-showcase.project-page');

Route::get('/services/{slug}', BusinessShowcaseServicePageController::class)
    ->where('slug', '[A-Za-z0-9-]+')
    ->name('business-showcase.service-page');
