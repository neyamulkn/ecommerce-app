<?php

return [
    'slug' => 'seller-offers-promotions',
    'name' => 'Offers & Promotions',
    'icon' => 'BadgePercent',
    'route' => null,
    'page' => null,
    'module_for' => 'seller',
    'sort_order' => 40,
    'children' => [
        [
            'slug' => 'seller-offers-view',
            'name' => 'My Offers',
            'icon' => 'Tags',
            'route' => '/seller/offers',
            'page' => 'SellerOffers',
            'sort_order' => 1,
            'permissions' => [
                ['seller-offers-manage', 'Manage Seller Offers', 'manage'],
            ],
        ],
        [
            'slug' => 'seller-promotions-view',
            'name' => 'My Promotions',
            'icon' => 'BadgePercent',
            'route' => '/seller/promotions',
            'page' => 'SellerPromotions',
            'sort_order' => 2,
            'permissions' => [
                ['seller-promotions-manage', 'Manage Seller Promotions', 'manage'],
            ],
        ],
        [
            'slug' => 'seller-marketplace-campaigns-view',
            'name' => 'Marketplace Campaigns',
            'icon' => 'PackageSearch',
            'route' => '/seller/marketplace-campaigns',
            'page' => 'SellerMarketplaceCampaigns',
            'sort_order' => 4,
            'permissions' => [
                ['seller-marketplace-campaigns-participate', 'Participate in Marketplace Campaigns', 'manage'],
            ],
        ],
        [
            'slug' => 'seller-coupons-view',
            'name' => 'Coupons',
            'icon' => 'TicketPercent',
            'route' => '/seller/coupons',
            'page' => 'SellerCoupons',
            'sort_order' => 3,
            'permissions' => [
                ['seller-coupons-manage', 'Manage Seller Coupons', 'manage'],
            ],
        ],
    ],
];
