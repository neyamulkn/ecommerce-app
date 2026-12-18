<?php

return [
    'slug' => 'seller-subscriptions',
    'name' => 'Seller Subscriptions',
    'icon' => 'BadgeDollarSign',
    'route' => '/seller-subscriptions',
    'page' => 'SellerSubscriptionsDashboard',
    'module_for' => 'admin',
    'sidebar_group' => 'Core Modules',
    'sort_order' => 105,
    'permissions' => [
        ['seller-subscriptions-plans-manage', 'Manage Subscription Plans', 'manage'],
        ['seller-subscriptions-manage', 'Manage Seller Subscriptions', 'manage'],
    ],
];
