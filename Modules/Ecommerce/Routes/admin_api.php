<?php

use Illuminate\Support\Facades\Route;
use Modules\Ecommerce\Http\Controllers\Admin\EcommerceBundleController;
use Modules\Ecommerce\Http\Controllers\Admin\EcommerceCollectionController;
use Modules\Ecommerce\Http\Controllers\Admin\EcommerceCouponController;
use Modules\Ecommerce\Http\Controllers\Admin\EcommerceCourierController;
use Modules\Ecommerce\Http\Controllers\Admin\EcommerceDashboardController;
use Modules\Ecommerce\Http\Controllers\Admin\EcommerceOnlinePaymentController;
use Modules\Ecommerce\Http\Controllers\Admin\EcommerceOrderController;
use Modules\Ecommerce\Http\Controllers\Admin\EcommerceProductController;
use Modules\Ecommerce\Http\Controllers\Admin\EcommerceSettingController;
use Modules\Ecommerce\Http\Controllers\Admin\EcommerceShippingController;

Route::prefix('ecommerce')
    ->group(function (): void {
        Route::get('/bundles/candidates', [EcommerceBundleController::class, 'candidates'])->middleware('role.permission:ecommerce-bundles');
        Route::get('/bundles', [EcommerceBundleController::class, 'index'])->middleware('role.permission:ecommerce-bundles');
        Route::post('/bundles', [EcommerceBundleController::class, 'store'])->middleware('role.permission:ecommerce-products-create');
        Route::get('/bundles/{product}', [EcommerceBundleController::class, 'show'])->middleware('role.permission:ecommerce-bundles');
        Route::put('/bundles/{product}', [EcommerceBundleController::class, 'update'])->middleware('role.permission:ecommerce-products-edit');
        Route::get('/collections/metadata', [EcommerceCollectionController::class, 'metadata'])->middleware('role.permission:ecommerce-collections');
        Route::get('/collections/options', [EcommerceCollectionController::class, 'options'])->middleware('role.permission:ecommerce-products');
        Route::get('/collections/product-candidates', [EcommerceCollectionController::class, 'productCandidates'])->middleware('role.permission:ecommerce-collections');
        Route::get('/collections', [EcommerceCollectionController::class, 'index'])->middleware('role.permission:ecommerce-collections');
        Route::post('/collections', [EcommerceCollectionController::class, 'store'])->middleware('role.permission:ecommerce-collections-create');
        Route::get('/collections/{collection}/products', [EcommerceCollectionController::class, 'products'])->middleware('role.permission:ecommerce-collections');
        Route::get('/collections/{collection}', [EcommerceCollectionController::class, 'show'])->middleware('role.permission:ecommerce-collections');
        Route::put('/collections/{collection}', [EcommerceCollectionController::class, 'update'])->middleware('role.permission:ecommerce-collections-edit');
        Route::delete('/collections/{collection}', [EcommerceCollectionController::class, 'destroy'])->middleware('role.permission:ecommerce-collections-delete');

        Route::get('/coupons', [EcommerceCouponController::class, 'index'])->middleware('role.permission:ecommerce-coupons');
        Route::post('/coupon-options/search', [EcommerceCouponController::class, 'options'])->middleware('role.permission:ecommerce-coupons');
        Route::post('/coupon-targets/search', [EcommerceCouponController::class, 'targets'])->middleware('role.permission:ecommerce-coupons');
        Route::get('/coupons/{coupon}/usages', [EcommerceCouponController::class, 'usages'])->middleware('role.permission:ecommerce-coupons');
        Route::get('/coupons/{coupon}', [EcommerceCouponController::class, 'show'])->middleware('role.permission:ecommerce-coupons');
        Route::post('/coupons', [EcommerceCouponController::class, 'store'])->middleware('role.permission:ecommerce-coupons-create');
        Route::put('/coupons/{coupon}', [EcommerceCouponController::class, 'update'])->middleware('role.permission:ecommerce-coupons-edit');
        Route::patch('/coupons/{coupon}/status', [EcommerceCouponController::class, 'updateStatus'])->middleware('role.permission:ecommerce-coupons-edit');
        Route::delete('/coupons/{coupon}', [EcommerceCouponController::class, 'destroy'])->middleware('role.permission:ecommerce-coupons-delete');
        Route::get('/overview', EcommerceDashboardController::class)
            ->middleware('role.permission:ecommerce-dashboard');

        Route::get('/orders', [EcommerceOrderController::class, 'index']);
        Route::get('/orders/create-options', [EcommerceOrderController::class, 'createOptions']);
        Route::get('/orders/customer-options', [EcommerceOrderController::class, 'customerOptions']);
        Route::get('/orders/product-options', [EcommerceOrderController::class, 'productOptions']);
        Route::post('/orders/quote', [EcommerceOrderController::class, 'quote']);
        Route::post('/orders', [EcommerceOrderController::class, 'store']);
        Route::post('/orders/bulk-status', [EcommerceOrderController::class, 'bulkStatus']);
        Route::get('/orders/{order}/quick', [EcommerceOrderController::class, 'quick']);
        Route::get('/orders/{order}/workspace', [EcommerceOrderController::class, 'workspace']);
        Route::get('/orders/{order}/fulfillment', [EcommerceOrderController::class, 'fulfillment']);
        Route::get('/orders/{order}/payments', [EcommerceOrderController::class, 'payments']);
        Route::get('/orders/{order}/returns', [EcommerceOrderController::class, 'returns']);
        Route::get('/orders/{order}/timeline', [EcommerceOrderController::class, 'timeline']);
        Route::get('/orders/{order}', [EcommerceOrderController::class, 'show']);
        Route::put('/orders/{order}', [EcommerceOrderController::class, 'update']);
        Route::post('/orders/{order}/cancel-items', [EcommerceOrderController::class, 'cancelItems']);
        Route::post('/orders/{order}/assign-staff', [EcommerceOrderController::class, 'assignStaff']);
        Route::post('/orders/{order}/payment/verify', [EcommerceOrderController::class, 'verifyPayment']);
        Route::post('/orders/{order}/payment/reject', [EcommerceOrderController::class, 'rejectPayment']);
        Route::post('/orders/{order}/payments', [EcommerceOrderController::class, 'collectPayment']);
        Route::post('/orders/{order}/payments/{payment}/void', [EcommerceOrderController::class, 'voidPayment']);
        Route::post('/orders/{order}/payments/{payment}/refund', [EcommerceOrderController::class, 'refundPayment']);
        Route::post('/orders/{order}/payments/{payment}/online-refund', [EcommerceOnlinePaymentController::class, 'refund']);
        Route::post('/orders/{order}/online-payments/{onlinePayment}/refund', [EcommerceOnlinePaymentController::class, 'refundReview']);
        Route::post('/orders/{order}/online-payments/{onlinePayment}/close', [EcommerceOnlinePaymentController::class, 'closeReview']);
        Route::get('/orders/{order}/payments/{payment}/receipt', [EcommerceOrderController::class, 'paymentReceipt']);
        Route::get('/orders/{order}/payments/{payment}/receipt/download', [EcommerceOrderController::class, 'downloadPaymentReceipt']);
        Route::post('/orders/{order}/shipments', [EcommerceOrderController::class, 'storeShipment']);
        Route::put('/orders/{order}/shipments/{shipment}', [EcommerceOrderController::class, 'updateShipment']);
        Route::post('/orders/{order}/shipments/{shipment}/courier', [EcommerceCourierController::class, 'send']);
        Route::post('/orders/{order}/shipments/{shipment}/courier/refresh', [EcommerceCourierController::class, 'refresh']);
        Route::post('/orders/{order}/returns', [EcommerceOrderController::class, 'storeReturn']);
        Route::put('/orders/{order}/returns/{return}', [EcommerceOrderController::class, 'updateReturn']);
        Route::post('/orders/{order}/returns/{return}/complete', [EcommerceOrderController::class, 'completeReturn']);
        Route::get('/orders/{order}/payment-proof/{attachment}', [EcommerceOrderController::class, 'paymentProof']);

        Route::get('/products', [EcommerceProductController::class, 'index'])
            ->middleware('role.permission:ecommerce-products');
        Route::get('/products-summary', [EcommerceProductController::class, 'summary'])
            ->middleware('role.permission:ecommerce-products');
        Route::get('/products/form-options', [EcommerceProductController::class, 'formOptions'])
            ->middleware('role.permission:ecommerce-products');
        Route::post('/products/bulk-status', [EcommerceProductController::class, 'bulkStatus'])
            ->name('ecommerce.products.bulk-status')
            ->middleware('role.permission:ecommerce-products-edit');
        Route::post('/products/bulk-delete', [EcommerceProductController::class, 'bulkDelete'])
            ->name('ecommerce.products.bulk-delete')
            ->middleware('role.permission:ecommerce-products-delete');
        Route::post('/products', [EcommerceProductController::class, 'store'])
            ->middleware('role.permission:ecommerce-products-create');
        Route::get('/products/{product}', [EcommerceProductController::class, 'show'])
            ->middleware('role.permission:ecommerce-products');
        Route::put('/products/{product}', [EcommerceProductController::class, 'update'])
            ->middleware('role.permission:ecommerce-products-edit');
        Route::delete('/products/{product}', [EcommerceProductController::class, 'destroy'])
            ->middleware('role.permission:ecommerce-products-delete');

        Route::get('/couriers', [EcommerceCourierController::class, 'index'])
            ->middleware('role.permission:ecommerce-couriers');
        Route::get('/couriers/options', [EcommerceCourierController::class, 'options']);
        Route::post('/couriers/send-orders', [EcommerceCourierController::class, 'sendOrders']);
        Route::post('/couriers/cash-received', [EcommerceCourierController::class, 'cashReceived'])
            ->middleware('role.permission:ecommerce-orders-payment');

        Route::get('/shipping', [EcommerceShippingController::class, 'index'])
            ->middleware('role.permission:ecommerce-shipping');
        Route::middleware('role.permission:ecommerce-shipping-edit')->group(function (): void {
            Route::put('/shipping/options', [EcommerceShippingController::class, 'updateOptions']);
            Route::post('/shipping/products/use-zones', [EcommerceShippingController::class, 'useZonesForProducts']);
            Route::post('/shipping/zones', [EcommerceShippingController::class, 'store']);
            Route::put('/shipping/zones/{zone}', [EcommerceShippingController::class, 'update']);
            Route::delete('/shipping/zones/{zone}', [EcommerceShippingController::class, 'destroy']);
        });

        Route::get('/settings', [EcommerceSettingController::class, 'show'])
            ->middleware('role.permission:ecommerce-settings');
        Route::put('/settings', [EcommerceSettingController::class, 'update'])
            ->middleware('role.permission:ecommerce-settings-edit');
    });
