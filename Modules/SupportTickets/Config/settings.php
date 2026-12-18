<?php

return [
    'general' => [
        'ticket_prefix' => 'TKT',
        'default_priority' => 'medium',
        'auto_close_days' => 7,
        'max_file_mb' => 5,
        'allow_customer_close' => false,
    ],
    'customer_portal' => [
        'show_agent_name' => false,
        'support_name' => 'Support Team',
        'support_avatar_path' => null,
    ],
    'automation' => [
        'auto_assignment_enabled' => false,
        'eligible_staff_ids' => [],
        'set_sla_due_date' => true,
        'start_progress_on_staff_reply' => true,
    ],
    'sla' => [
        'urgent' => ['first_response_hours' => 1, 'resolution_hours' => 4],
        'high' => ['first_response_hours' => 4, 'resolution_hours' => 24],
        'medium' => ['first_response_hours' => 12, 'resolution_hours' => 48],
        'low' => ['first_response_hours' => 24, 'resolution_hours' => 72],
    ],
    'notifications' => [
        'new_ticket' => true,
        'reply' => true,
        'status_change' => true,
        'assigned' => true,
        'overdue' => true,
        'customer_email' => true,
    ],
];
