<?php

use Illuminate\Foundation\Http\Middleware\ValidateCsrfToken;
use Illuminate\Support\Facades\Route;
use Modules\Marketing\Http\Controllers\MarketingEmailTrackingController;
use Modules\Marketing\Http\Controllers\MarketingUnsubscribeController;

Route::get('/marketing/email/open/{token}.gif', [MarketingEmailTrackingController::class, 'open'])
    ->whereUuid('token')
    ->name('marketing.email.open');

Route::get('/marketing/unsubscribe/{token}', [MarketingUnsubscribeController::class, 'show'])
    ->whereUuid('token')
    ->name('marketing.unsubscribe.show');
Route::post('/marketing/unsubscribe/{token}', [MarketingUnsubscribeController::class, 'store'])
    ->withoutMiddleware(ValidateCsrfToken::class)
    ->whereUuid('token')
    ->name('marketing.unsubscribe.store');
