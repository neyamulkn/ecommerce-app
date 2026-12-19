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
        // An order whose online payment never came gives its stock back after this many hours (0 = keep it).
        'release_unpaid_online_after_hours' => 3,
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
    // Storefront product card look (Ecommerce settings → Product card). Keys mirror Resources/js/productCardSettings.js.
    'product_card' => [
        'preset' => 'standard',
        'show_discount_badge' => true,
        'show_wishlist' => true,
        'show_brand' => false,
        'show_rating' => true,
        'show_review_count' => true,
        'show_compare_price' => true,
        'show_savings' => false,
        'low_stock' => 'offers',
        'show_add_to_cart' => true,
        'image_ratio' => 'square',
        'image_fit' => 'cover',
        'corners' => 'rounded',
        'surface' => 'border',
        'hover' => 'lift',
        'title_lines' => 2,
        'button_style' => 'outline',
        'button_text' => '',
    ],
    // Delivery charges (Ecommerce → Shipping). Zones and their rates live in their own tables.
    'shipping' => [
        // A product's own fixed charge counts once per product line ("product") or for every unit ("unit").
        'fixed_charge_per' => 'product',
        // cm³ that count as 1 kg, so large but light parcels are priced by their size (0 = off).
        'volumetric_divisor' => 5000,
        // Added per unit on top of the zone charge, by the product's shipping class.
        'class_charges' => [
            'Bulky' => 0,
            'Fragile' => 0,
            'Battery / restricted' => 0,
        ],
    ],
    // Cash on delivery rules. Areas, products and sellers have their own switch; empty amounts mean "no limit".
    'cod' => [
        'enabled' => true,
        // none, fixed (amount) or percent (of the order total)
        'fee_type' => 'none',
        'fee_value' => 0,
        'fee_free_from' => null,
        'minimum_order' => null,
        'maximum_order' => null,
        'allow_guests' => true,
        'new_customer_maximum' => null,
        'block_after_cancellations' => null,
        // none, shipping (the delivery charge) or percent (of the order total)
        'advance_type' => 'none',
        'advance_value' => 0,
        'advance_from' => null,
        'advance_instructions' => '',
    ],
    'returns' => [
        'customer_requests_enabled' => true,
        'return_window_days' => 14,
        'instructions' => 'Keep the product unused and in its original packaging until your request is approved.',
    ],
];
