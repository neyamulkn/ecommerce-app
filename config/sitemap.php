<?php

return [
    'cache_key' => 'seo_sitemap_xml',
    'cache_version_key' => 'seo_sitemap_version',
    'cache_ttl' => 300,
    'chunk_size' => 1000,
    'configured_sources' => [

        // Keep only core application sources here. Public modules define
        // their sources inside their own Config/sitemap.php file.
        // Path parameters must be present in columns, if they are not the same as column name aliases can be used, e.g. if path set /{page_slug} but column is 'slug', then use alias 'slug as page_slug'
        'pages' => [
            'table' => 'pages',
            'path' => '/{slug}',
            'columns' => ['id', 'slug', 'updated_at'],
            'where' => [
                ['status', '=', 1],
                ['is_home', '=', 0],
                ['slug', '!=', 'home'],
            ],
            'order_by' => 'slug',
            'lastmod' => 'updated_at',
            'changefreq' => 'weekly',
            'priority' => '0.8',
            // Add the homepage as "/" because the "home" page slug is excluded
            // above to avoid generating a duplicate "/home" URL.
            'static_entries' => [
                [
                    'path' => '/',
                    'changefreq' => 'daily',
                    'priority' => '1.0',
                ],
            ],
        ],
        // Core source example:
        // 'news' => [
        //     'table' => 'news',
        //     'path' => '/news/{slug}',
        //     'columns' => ['id', 'slug', 'updated_at'],
        //     'where' => [
        //         ['status', '=', 'publish'],
        //     ],
        //     'order_by' => 'slug',
        //     'lastmod' => 'updated_at',
        //     'changefreq' => 'weekly',
        //     'priority' => '0.7',
        // ],
        // 'categories' => [
        //     'table' => 'categories',
        //     'path' => '/category/{slug}',
        //     'columns' => ['id', 'slug', 'updated_at'],
        //     'where' => [
        //         ['status', '=', 1],
        //     ],
        //     'priority' => '0.6',
        // ],
        //
        // Joined source example:
        // 'news-by-category' => [
        //     'table' => 'news',
        //     'joins' => [
        //         ['categories', 'categories.id', '=', 'news.category_id'],
        //     ],
        //     'path' => '/news/{category_slug}/{news_slug}',
        //     'columns' => [
        //         'categories.slug as category_slug',
        //         'news.slug as news_slug',
        //         'news.updated_at as updated_at',
        //     ],
        //     'where' => [
        //         ['news.status', '=', 'publish'],
        //     ],
        //     'order_by' => 'news.id',
        // ],
    ],
];
