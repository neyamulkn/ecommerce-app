<?php

return [
    'general' => ['items_per_page' => 20],
    'sending' => [
        'daily_frequency_limit' => 2,
        'operating_days' => [1, 2, 3, 4, 5, 6, 7],
        'sending_hours_enabled' => true,
        'sending_hours_start' => '09:00',
        'sending_hours_end' => '21:00',
    ],
    'tracking' => [
        'email_opens_enabled' => true,
        'link_clicks_enabled' => true,
    ],
    'email' => [
        'unsubscribe_enabled' => false,
        'unsubscribe_message' => 'You are receiving this marketing email from our business.',
        'unsubscribe_link_label' => 'Unsubscribe',
    ],
];
