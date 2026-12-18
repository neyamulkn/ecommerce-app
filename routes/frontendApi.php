<?php

use App\Http\Controllers\Api\ContactFormController;
use App\Http\Controllers\Api\LanguageController;
use App\Http\Controllers\Api\MenuController;
use App\Http\Controllers\Api\PageBuilderController;
use App\Http\Controllers\Api\SiteSectionController;
use App\Http\Controllers\Api\SiteSettingController;
use App\Http\Controllers\Api\TranslationController;
use Illuminate\Support\Facades\Route;

Route::controller(SiteSettingController::class)->group(function () {
    Route::get('/get/site-settings', 'siteSettings');
});

Route::post('/contact-form/submit', [ContactFormController::class, 'submit']);
Route::get('/pages/{slug}', [PageBuilderController::class, 'show']);
Route::get('/menus/{location}', [MenuController::class, 'getMenuByLocation']);
Route::get('/site-section/{type}', [SiteSectionController::class, 'show']);
Route::post('/site-section/{type}', [SiteSectionController::class, 'update']);
Route::get('/translations/{locale?}', [TranslationController::class, 'frontendTranslations']);
Route::post('/translation/resolve', [TranslationController::class, 'frontendResolve'])->middleware('throttle:30,1');
Route::get('/admin-auth/translations/{locale?}', [TranslationController::class, 'guestBackendTranslations'])->middleware('throttle:60,1');
Route::post('/admin-auth/translation/resolve', [TranslationController::class, 'guestBackendResolve'])->middleware('throttle:20,1');
Route::get('/languages', [LanguageController::class, 'active']);
