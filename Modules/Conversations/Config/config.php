<?php

return [
    'name' => 'Conversations',
    'settings_ui' => 'page',
    'settings_page' => 'conversations/settings',

    /*
    |--------------------------------------------------------------------------
    | Conversations Module Config
    |--------------------------------------------------------------------------
    |
    | Keep fixed developer options here. These values are loaded into Laravel
    | config and can be read with: config('conversations.key')
    |
    */
    'features' => [
        'dashboard' => true,
        'inbox' => true,
    ],
    'messages' => [
        'max_upload_mb' => 16,
        'allowed_extensions' => ['jpg', 'jpeg', 'png', 'webp', 'pdf', 'doc', 'docx', 'xls', 'xlsx', 'mp3', 'ogg', 'mp4', '3gp'],
        'storage_disk' => 'public',
    ],
];
