<?php

use Illuminate\Support\Facades\Route;
use Modules\MultiVendor\Http\Controllers\SellerEmailVerificationController;

Route::get('/seller/email/verify/{id}/{hash}', SellerEmailVerificationController::class)
    ->middleware(['signed', 'throttle:6,1'])
    ->whereNumber('id')
    ->name('multi-vendor.email.verify');

Route::view('/seller/{path?}', 'multi-vendor::seller')
    ->where('path', '.*')
    ->name('multi-vendor.seller');
