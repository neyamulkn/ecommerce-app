<?php

return [
    'name' => 'HRM',
    'settings_ui' => 'page',
    'settings_page' => 'hrm/settings',

    /*
    |--------------------------------------------------------------------------
    | HRM Module Config
    |--------------------------------------------------------------------------
    |
    | Keep fixed developer options here. These values are loaded into Laravel
    | config and can be read with: config('hrm.key')
    |
    */
    'features' => [
        'dashboard' => true,
    ],
];