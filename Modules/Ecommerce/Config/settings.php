<?php

return [
    /*
    |--------------------------------------------------------------------------
    | Module Settings Defaults
    |--------------------------------------------------------------------------
    |
    | These values are copied to installed_modules.settings on install.
    | Use this file for runtime options that may later be editable from admin.
    |
    */
    'enabled' => true,
    'notify_admin' => false,
    'checkout' => [
        'allow_guest_checkout' => true,
        'allow_login_during_checkout' => true,
        'allow_account_creation' => true,
        'guest_cart_expiry_days' => 30,
        'checkout_session_minutes' => 60,
        // Orders at or above this amount ship free (empty = off). Shown as a progress bar in the cart.
        'free_shipping_minimum' => null,
    ],
    'order_approval' => [
        'automation_enabled' => false,
        'auto_confirm_returning_customers' => false,
        'completed_orders_required' => 1,
        'always_review_guest_orders' => true,
        'review_orders_above' => null,
    ],
    'payment_handling' => [
        'auto_confirm_fully_paid_orders' => false,
    ],
    'store_credit' => [
        'enabled' => false,
        'allow_at_checkout' => true,
        'allow_customer_refund_choice' => true,
        'default_refund_destination' => 'original_payment',
    ],
    'cancellations' => [
        'customer_requests_enabled' => true,
    ],
    'returns' => [
        'customer_requests_enabled' => true,
        'return_window_days' => 14,
        'instructions' => 'Keep the product unused and in its original packaging until your request is approved.',
    ],
];
