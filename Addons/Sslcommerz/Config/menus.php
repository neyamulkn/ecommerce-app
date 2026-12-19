<?php

// No sidebar entry: the settings open from Settings > Payment Methods, and as a drawer from Modules & Add-ons.
return [
    'slug' => 'sslcommerz',
    'name' => 'SSLCommerz',
    'icon' => 'CreditCard',
    'route' => '/sslcommerz',
    'page' => 'SslcommerzSettings',
    'module_for' => 'admin',
    'parent' => 'module-manager',
    'show_in_sidebar' => false,
    'sort_order' => 3,
    'permissions' => [
        ['sslcommerz-edit', 'Edit SSLCommerz', 'edit'],
    ],
];
