<?php

return [
    'name' => 'Multi-Vendor',
    'settings_ui' => 'none',
    'settings_page' => null,

    'portal_defaults' => [
        'registration_enabled' => true,
        'require_email_verification' => true,
        'require_admin_approval' => true,
        'fulfillment_mode' => 'admin',
        'return_management_mode' => 'admin',
        'commission_enabled' => true,
        // Safety fallback used only if the required Global Default rule is missing.
        'default_commission_type' => 'percentage',
        'default_commission_value' => 10,
        'settlement_hold_days' => 14,
        'minimum_payout_amount' => 500,
    ],

    /*
    |--------------------------------------------------------------------------
    | Multi Vendor Module Config
    |--------------------------------------------------------------------------
    |
    | Keep fixed developer options here. These values are loaded into Laravel
    | config and can be read with: config('multi-vendor.key')
    |
    */
    'features' => [
        'offer_submissions' => true,
    ],

];
