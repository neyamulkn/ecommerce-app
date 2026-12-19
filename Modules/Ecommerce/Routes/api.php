<?php

use App\Http\Middleware\EnsureUserType;
use Illuminate\Support\Facades\Route;
use Modules\Ecommerce\Http\Controllers\Customer\CustomerOrderController;
use Modules\Ecommerce\Http\Controllers\EcommerceCartController;
use Modules\Ecommerce\Http\Controllers\EcommerceCheckoutController;
use Modules\Ecommerce\Http\Controllers\EcommerceShippingQuoteController;
use Modules\Ecommerce\Http\Controllers\EcommerceStorefrontController;

Route::prefix('ecommerce')->name('ecommerce.storefront.')->group(function (): void {
    Route::post('/bundles/{product}/quote', \Modules\Ecommerce\Http\Controllers\EcommerceBundleQuoteController::class)->middleware('throttle:120,1');
    Route::get('/cart', [EcommerceCartController::class, 'show'])->name('cart.show');
    Route::post('/cart/items', [EcommerceCartController::class, 'store'])->middleware('throttle:120,1')->name('cart.items.store');
    Route::patch('/cart/items/{item}', [EcommerceCartController::class, 'update'])->middleware('throttle:120,1')->name('cart.items.update');
    Route::delete('/cart/items/{item}', [EcommerceCartController::class, 'destroy'])->middleware('throttle:120,1')->name('cart.items.destroy');
    Route::patch('/cart/coupon', [EcommerceCartController::class, 'coupon'])->middleware('throttle:20,1')->name('cart.coupon');
    Route::post('/checkout', [EcommerceCheckoutController::class, 'store'])->middleware('throttle:30,1')->name('checkout.store');
    Route::get('/checkout', [EcommerceCheckoutController::class, 'show'])->name('checkout.show');
    Route::patch('/checkout/area', [EcommerceCheckoutController::class, 'area'])->middleware('throttle:60,1')->name('checkout.area');
    Route::get('/shipping/areas', [EcommerceShippingQuoteController::class, 'areas'])->name('shipping.areas');
    Route::post('/shipping/quote', [EcommerceShippingQuoteController::class, 'quote'])->middleware('throttle:120,1')->name('shipping.quote');
    Route::patch('/checkout/coupon', [EcommerceCheckoutController::class, 'coupon'])->middleware('throttle:20,1')->name('checkout.coupon');
    Route::post('/checkout/place-order', [EcommerceCheckoutController::class, 'place'])->middleware('throttle:10,1')->name('checkout.place');
    Route::get('/products', [EcommerceStorefrontController::class, 'index'])->name('products.index');
    Route::get('/catalog-options', [EcommerceStorefrontController::class, 'catalogOptions'])->name('catalog-options');
    Route::get('/products/{slug}', [EcommerceStorefrontController::class, 'show'])->name('products.show');
});

Route::prefix('customer/ecommerce')
    ->middleware(['auth:sanctum', EnsureUserType::class.':customer'])
    ->name('ecommerce.customer.')
    ->group(function (): void {
        Route::get('/orders', [CustomerOrderController::class, 'index'])->name('orders.index');
        Route::get('/orders/{order}', [CustomerOrderController::class, 'show'])->whereNumber('order')->name('orders.show');
        Route::post('/orders/{order}/cancel', [CustomerOrderController::class, 'cancel'])
            ->middleware('throttle:5,1')->whereNumber('order')->name('orders.cancel');
        Route::post('/orders/{order}/cancel-items', [CustomerOrderController::class, 'cancelItems'])
            ->middleware('throttle:5,1')->whereNumber('order')->name('orders.cancel-items');
        Route::post('/orders/{order}/returns', [CustomerOrderController::class, 'storeReturn'])
            ->middleware('throttle:10,1')->whereNumber('order')->name('orders.returns.store');
        Route::post('/orders/{order}/payment-submission', [CustomerOrderController::class, 'submitPayment'])
            ->middleware('throttle:10,1')->whereNumber('order')->name('orders.payment-submission');
        Route::get('/orders/{order}/payments/{payment}/receipt/download', [CustomerOrderController::class, 'downloadPaymentReceipt'])
            ->middleware('throttle:60,1')->whereNumber('order')->whereNumber('payment')->name('orders.payments.receipt.download');
    });
