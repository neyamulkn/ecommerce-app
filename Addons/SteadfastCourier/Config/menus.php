<?php

// No sidebar entry: the settings open as a drawer from Modules & Add-ons (see settings_drawer in
// addon.json). The menu record stays, under Modules & Add-ons, so its permissions can be granted.
return [
    'slug' => 'steadfast-courier',
    'name' => 'Steadfast Courier',
    'icon' => 'Truck',
    'route' => '/steadfast-courier',
    'page' => 'SteadfastCourierSettings',
    'module_for' => 'admin',
    'parent' => 'module-manager',
    'show_in_sidebar' => false,
    'sort_order' => 2,
    'permissions' => [
        ['steadfast-courier-edit', 'Edit Steadfast Courier', 'edit'],
    ],
];
