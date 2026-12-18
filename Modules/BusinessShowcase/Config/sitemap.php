<?php

return [
    'configured_sources' => [
        'products' => [
            'table' => 'business_showcase_products',
            'path' => '/products/{slug}',
            'columns' => ['id', 'slug', 'updated_at'],
            'where' => [
                ['status', '=', 'published'],
            ],
            'order_by' => 'slug',
            'lastmod' => 'updated_at',
            'changefreq' => 'weekly',
            'priority' => '0.8',
            'static_entries' => [
                [
                    'path' => '/products',
                    'changefreq' => 'daily',
                    'priority' => '0.9',
                ],
            ],
        ],
    ],
];
