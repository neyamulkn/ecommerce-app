<?php

return [
    'slug' => 'seller-coupons-view',
    'name' => 'Coupons',
    'icon' => 'TicketPercent',
    'route' => '/seller/coupons',
    'page' => 'SellerCoupons',
    'module_for' => 'seller',
    'sort_order' => 41,
    'permissions' => [
        ['seller-coupons-manage', 'Manage Seller Coupons', 'manage'],
    ],
];
