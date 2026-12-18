<?php

return [
    'name'          => 'Support Tickets',
    'hide_from_module_list' => false,
    'settings_ui'   => 'page',
    'settings_page' => 'support-tickets/settings',

    'features' => [
        'dashboard'       => true,
        'my_tickets'      => true,
        'categories'      => true,
        'reports'         => true,
        'email_notify'    => true,
        'attachments'     => true,
        'canned_responses'=> false,
    ],

    'priorities' => ['low', 'medium', 'high', 'urgent'],

    'statuses' => ['open', 'in_progress', 'awaiting_response', 'pending', 'resolved', 'closed'],
];
