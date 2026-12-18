<?php

return [
    'slug' => 'multi-vendor',
    'name' => 'Multi-Vendor',
    'icon' => 'Store',
    'route' => null,
    'page' => null,
    'module_for' => 'admin',
    'sidebar_group' => 'Core Modules',
    'sort_order' => 100,
    'children' => [
        [
            'slug' => 'multi-vendor-sellers',
            'name' => 'Sellers',
            'icon' => 'Store',
            'route' => '/multi-vendor/sellers',
            'page' => 'MultiVendorSellers',
            'sort_order' => 1,
            'permissions' => [
                ['multi-vendor-sellers-create', 'Create Seller', 'create'],
                ['multi-vendor-sellers-edit', 'Edit Seller', 'edit'],
                ['multi-vendor-sellers-delete', 'Delete Seller', 'delete'],
            ],
        ],

        [
            'slug' => 'multi-vendor-finance',
            'name' => 'Seller Finance',
            'icon' => 'WalletCards',
            'route' => '/multi-vendor/finance',
            'page' => 'MultiVendorFinance',
            'sort_order' => 2,
            'permissions' => [
                ['multi-vendor-commissions-manage', 'Manage Seller Commissions', 'manage'],
                ['multi-vendor-payouts-manage', 'Manage Seller Payouts', 'manage'],
            ],
        ],

        [
            'slug' => 'multi-vendor-settings',
            'name' => 'Seller Portal Settings',
            'icon' => 'Settings',
            'route' => '/multi-vendor/settings',
            'page' => 'MultiVendorSettings',
            'sort_order' => 3,
            'permissions' => [
                ['multi-vendor-settings-edit', 'Edit Seller Portal Settings', 'edit'],
            ],
        ],

    ],
];
