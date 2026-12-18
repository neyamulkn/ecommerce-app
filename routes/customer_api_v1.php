<?php

use App\Http\Controllers\Api\V1\CustomerAuthController;
use App\Http\Controllers\Api\V1\CustomerStoreCreditController;
use App\Http\Controllers\Api\V1\CustomerWishlistController;
use App\Http\Controllers\Api\V1\NotificationController;
use App\Http\Middleware\EnsureUserType;
use Illuminate\Support\Facades\Route;

/*
|--------------------------------------------------------------------------
| API Routes
|--------------------------------------------------------------------------
*/

Route::post('/login', [CustomerAuthController::class, 'login'])->middleware('throttle:customer-login');
Route::post('/login/otp/request', [CustomerAuthController::class, 'requestLoginOtp'])->middleware('throttle:5,1');
Route::post('/login/otp/verify', [CustomerAuthController::class, 'verifyLoginOtp'])->middleware('throttle:10,1');
Route::post('/register', [CustomerAuthController::class, 'register'])->middleware('throttle:5,1');
Route::post('/social/exchange', [CustomerAuthController::class, 'exchangeSocialLogin'])->middleware('throttle:10,1');
Route::post('/forgot-password', [CustomerAuthController::class, 'forgotPassword'])->middleware('throttle:5,1');
Route::post('/reset-password', [CustomerAuthController::class, 'resetPassword'])->middleware('throttle:5,1');
Route::get('/account/setup', [CustomerAuthController::class, 'setupStatus'])->middleware('throttle:20,1');
Route::post('/account/setup', [CustomerAuthController::class, 'setupPassword'])->middleware('throttle:10,1');

Route::middleware(['auth:sanctum', EnsureUserType::class.':customer'])->group(function (): void {
    Route::get('/me', [CustomerAuthController::class, 'user']);
    Route::put('/profile', [CustomerAuthController::class, 'updateProfile']);
    Route::post('/profile/contact-change/request', [CustomerAuthController::class, 'requestContactChange'])->middleware('throttle:3,1');
    Route::post('/profile/contact-change/verify', [CustomerAuthController::class, 'verifyContactChange'])->middleware('throttle:10,1');
    Route::put('/password', [CustomerAuthController::class, 'updatePassword'])->middleware('throttle:10,1');
    Route::post('/email/verification-notification', [CustomerAuthController::class, 'resendEmailVerification'])->middleware('throttle:3,1');
    Route::get('/sessions', [CustomerAuthController::class, 'sessions']);
    Route::delete('/sessions/{tokenId}', [CustomerAuthController::class, 'revokeSession'])->whereNumber('tokenId');
    Route::delete('/sessions', [CustomerAuthController::class, 'revokeOtherSessions']);
    Route::post('/logout', [CustomerAuthController::class, 'logout']);
    Route::get('/store-credit', [CustomerStoreCreditController::class, 'show']);

    Route::prefix('wishlist')->middleware('throttle:60,1')->group(function (): void {
        Route::get('/', [CustomerWishlistController::class, 'index']);
        Route::post('/', [CustomerWishlistController::class, 'store']);
        Route::post('/sync', [CustomerWishlistController::class, 'sync']);
        Route::delete('/{type}/{id}', [CustomerWishlistController::class, 'destroy'])->where('type', '[a-z]+')->whereNumber('id');
    });

    Route::prefix('notifications')->group(function (): void {
        Route::get('/', [NotificationController::class, 'index']);
        Route::get('/unread-count', [NotificationController::class, 'unreadCount']);
        Route::post('/mark-all-read', [NotificationController::class, 'markAllRead']);
        Route::post('/{id}/read', [NotificationController::class, 'markRead'])->whereNumber('id');
    });
});
