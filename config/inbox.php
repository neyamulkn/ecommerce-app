<?php

return [
    /*
    | The current application is single-workspace. SaaS hosts can replace the
    | WorkspaceContext binding without changing Inbox models or services.
    */
    'workspace_key' => 'default',

    'pagination' => [
        'items' => 30,
        'messages' => 30,
        'max' => 50,
    ],

    'attachments' => [
        'max_files' => 5,
        'max_file_mb' => 5,
        'allowed_extensions' => ['pdf', 'jpg', 'jpeg', 'png', 'webp', 'txt', 'csv', 'docx', 'xlsx'],
    ],
];
