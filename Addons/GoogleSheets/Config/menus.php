<?php

// No sidebar entry: Google Sheets opens as a drawer from Modules & Add-ons (see settings_drawer in
// addon.json). The menu record stays, under Modules & Add-ons, so its permissions can be granted.
return [
    'slug' => 'google-sheets',
    'name' => 'Google Sheets',
    'icon' => 'Sheet',
    'route' => '/google-sheets',
    'page' => 'GoogleSheetsDashboard',
    'module_for' => 'admin',
    'parent' => 'module-manager',
    'show_in_sidebar' => false,
    'sort_order' => 1,
    'permissions' => [
        ['google-sheets-create', 'Create Google Sheet Connection', 'create'],
        ['google-sheets-edit', 'Edit Google Sheet Connection', 'edit'],
        ['google-sheets-delete', 'Delete Google Sheet Connection', 'delete'],
    ],
];
