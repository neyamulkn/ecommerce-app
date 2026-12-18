<?php

return [
    'slug' => 'marketing',
    'name' => 'Marketing Tools',
    'icon' => 'Megaphone',
    'module_for' => 'admin',
    'sidebar_group' => 'COMMUNICATION',
    'sort_order' => 41,
    'children' => [
        ['slug' => 'marketing-subscribers', 'name' => 'Newsletter Subscribers', 'icon' => 'Mail', 'route' => '/marketing/subscribers', 'page' => 'MarketingSubscribers', 'sort_order' => 3, 'permissions' => [
            ['marketing-subscribers-create', 'Add or Import Subscribers', 'create'],
            ['marketing-subscribers-edit', 'Edit or Unsubscribe Subscribers', 'edit'],
            ['marketing-subscribers-delete', 'Delete Subscribers', 'delete'],
            ['marketing-subscribers-export', 'Export Subscribers', 'export'],
        ]],
        ['slug' => 'marketing-campaigns', 'name' => 'Campaigns', 'icon' => 'Megaphone', 'route' => '/marketing/campaigns', 'page' => 'MarketingCampaigns', 'sort_order' => 1, 'permissions' => [
            ['marketing-campaigns-create', 'Create Campaign', 'create'],
            ['marketing-campaigns-edit', 'Edit Campaign', 'edit'],
            ['marketing-campaigns-delete', 'Delete Campaign', 'delete'],
            ['marketing-campaigns-launch', 'Launch Campaign', 'status'],
        ]],
        ['slug' => 'marketing-audiences', 'name' => 'Audiences', 'icon' => 'Users', 'route' => '/marketing/audiences', 'page' => 'MarketingAudiences', 'sort_order' => 2, 'permissions' => [
            ['marketing-audiences-create', 'Create Audience', 'create'],
            ['marketing-audiences-edit', 'Edit Audience', 'edit'],
            ['marketing-audiences-delete', 'Delete Audience', 'delete'],
        ]],
        ['slug' => 'marketing-reports', 'name' => 'Campaign Reports', 'icon' => 'ChartColumn', 'route' => '/marketing/reports', 'page' => 'MarketingReports', 'sort_order' => 3],
        ['slug' => 'marketing-settings', 'name' => 'Settings', 'icon' => 'Settings', 'route' => '/marketing/settings', 'page' => 'MarketingSettings', 'sort_order' => 4, 'permissions' => [
            ['marketing-settings-edit', 'Edit Marketing Settings', 'edit'],
        ]],
    ],
];
