<?php

return [
    'name' => 'Task Management',
    'hide_from_module_list' => false,
    'settings_ui' => 'page',
    'settings_page' => 'task-management/settings',

    /*
    |--------------------------------------------------------------------------
    | Task Management Module Config
    |--------------------------------------------------------------------------
    |
    | Keep fixed developer options here. These values are loaded into Laravel
    | config and can be read with: config('task-management.key')
    |
    */
    'features' => [
        'dashboard' => true,
    ],
];
