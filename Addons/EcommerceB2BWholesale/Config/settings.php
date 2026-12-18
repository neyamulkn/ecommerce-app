<?php

return [
    'pricing' => [
        'product_specific_enabled' => true,
        'bulk_rules_enabled' => true,
        'allow_public_pricing' => true,
        'allow_customer_specific_pricing' => true,
        'allow_purchase_restrictions' => true,
        'default_audience' => 'approved_b2b',
        'default_minimum_quantity' => 10,
    ],
    'applications' => [
        'enabled' => true,
        'require_documents' => false,
        'allow_reapplication' => true,
    ],
];
