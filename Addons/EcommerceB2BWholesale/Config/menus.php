<?php

return [
    'slug' => 'ecommerce-b2b-wholesale',
    'name' => 'B2B & Wholesale',
    'icon' => 'Building2',
    'route' => null,
    'page' => null,
    'module_for' => 'admin',
    'sidebar_group' => 'Core Modules',
    'sort_order' => 110,
    'children' => [
        ['slug' => 'ecommerce-b2b-wholesale-dashboard', 'name' => 'Dashboard', 'icon' => 'LayoutDashboard', 'route' => '/ecommerce-b2b-wholesale', 'page' => 'EcommerceB2BWholesaleDashboard', 'sort_order' => 1],
        [
            'slug' => 'ecommerce-b2b-wholesale-applications',
            'name' => 'Wholesale Applications',
            'icon' => 'ClipboardCheck',
            'route' => '/ecommerce-b2b-wholesale/applications',
            'page' => 'B2BApplicationsPage',
            'sort_order' => 2,
            'permissions' => [
                ['ecommerce-b2b-wholesale-applications-review', 'Review Wholesale Applications', 'edit'],
            ],
        ],
        [
            'slug' => 'ecommerce-b2b-wholesale-customers',
            'name' => 'B2B Customers',
            'icon' => 'Users',
            'route' => '/ecommerce-b2b-wholesale/customers',
            'page' => 'B2BCustomersPage',
            'sort_order' => 3,
            'permissions' => [
                ['ecommerce-b2b-wholesale-customers-create', 'Create B2B Customers', 'create'],
                ['ecommerce-b2b-wholesale-customers-edit', 'Edit B2B Customers', 'edit'],
                ['ecommerce-b2b-wholesale-customers-delete', 'Delete B2B Customers', 'delete'],
            ],
        ],
        [
            'slug' => 'ecommerce-b2b-wholesale-groups',
            'name' => 'Customer Groups',
            'icon' => 'UsersRound',
            'route' => '/ecommerce-b2b-wholesale/groups',
            'page' => 'B2BCustomerGroupsPage',
            'sort_order' => 4,
            'permissions' => [
                ['ecommerce-b2b-wholesale-groups-create', 'Create Customer Groups', 'create'],
                ['ecommerce-b2b-wholesale-groups-edit', 'Edit Customer Groups', 'edit'],
                ['ecommerce-b2b-wholesale-groups-delete', 'Delete Customer Groups', 'delete'],
            ],
        ],
        [
            'slug' => 'ecommerce-b2b-wholesale-pricing',
            'name' => 'Bulk Pricing Rules',
            'icon' => 'BadgePercent',
            'route' => '/ecommerce-b2b-wholesale/pricing',
            'page' => 'B2BPricingRulesPage',
            'sort_order' => 5,
            'permissions' => [
                ['ecommerce-b2b-wholesale-pricing-create', 'Create Bulk Pricing Rules', 'create'],
                ['ecommerce-b2b-wholesale-pricing-edit', 'Edit Bulk Pricing Rules', 'edit'],
                ['ecommerce-b2b-wholesale-pricing-delete', 'Delete Bulk Pricing Rules', 'delete'],
            ],
        ],
        ['slug' => 'ecommerce-b2b-wholesale-quotations', 'name' => 'Quotations', 'icon' => 'FileText', 'route' => '/ecommerce-b2b-wholesale/quotations', 'page' => 'B2BQuotationsPage', 'sort_order' => 6],
        [
            'slug' => 'ecommerce-b2b-wholesale-settings',
            'name' => 'Settings',
            'icon' => 'Settings',
            'route' => '/ecommerce-b2b-wholesale/settings',
            'page' => 'B2BWholesaleSettingsPage',
            'sort_order' => 7,
            'permissions' => [
                ['ecommerce-b2b-wholesale-settings-edit', 'Edit B2B & Wholesale Settings', 'edit'],
            ],
        ],
    ],
];
