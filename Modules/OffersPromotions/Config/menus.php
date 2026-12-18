<?php

return [
    'slug' => 'offers-promotions',
    'name' => 'Offers & Promotions',
    'icon' => 'BadgePercent',
    'route' => null,
    'page' => null,
    'module_for' => 'admin',
    'sidebar_group' => 'Core Modules',
    'sort_order' => 110,
    'children' => [
        [
            'slug' => 'offers-promotions-dashboard',
            'name' => 'Dashboard',
            'icon' => 'LayoutDashboard',
            'route' => '/offers-promotions',
            'page' => 'OffersPromotionsDashboard',
            'sort_order' => 1,
        ],
        [
            'slug' => 'offers-promotions-offers',
            'name' => 'All Offers',
            'icon' => 'Tags',
            'route' => '/offers-promotions/offers',
            'page' => 'Offers',
            'sort_order' => 2,
            'permissions' => [
                ['offers-promotions-offers-create', 'Create Offer', 'create'],
                ['offers-promotions-offers-edit', 'Edit Offer', 'edit'],
                ['offers-promotions-offers-delete', 'Delete Offer', 'delete'],
            ],
        ],
    ],
];
