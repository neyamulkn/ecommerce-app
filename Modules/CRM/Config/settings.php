<?php

return [
    /*
    |--------------------------------------------------------------------------
    | CRM Admin Settings Defaults
    |--------------------------------------------------------------------------
    |
    | These are default values for the CRM Settings page. On install/update the
    | admin can save custom values into the installed module settings column.
    |
    */
    'general' => [
        'default_lead_status' => 'new',
    ],
    'automation' => [
        'auto_assignment_enabled' => false,
        'eligible_staff_ids' => [],
        'contact_form_leads_enabled' => true,
        'contact_form_follow_up_hours' => 24,
        'first_response_alert_minutes' => 60,
    ],
    'sales_automation' => [
        'sent_stage' => 'proposal_sent',
        'viewed_stage' => null,
        'accepted_stage' => 'negotiation',
        'rejected_stage' => null,
        'expired_stage' => null,
        'recovery_follow_up_hours' => 24,
        'won_trigger' => 'payment',
    ],
    'notifications' => [
        'follow_up_reminders_enabled' => true,
        'follow_up_reminder_offset_minutes' => 60,
        'follow_up_reminder_channels' => [],
    ],
    'follow_up' => [
        'upcoming_days' => null,
    ],
];
