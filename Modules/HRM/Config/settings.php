<?php

/*
|--------------------------------------------------------------------------
| Module Settings Defaults
|--------------------------------------------------------------------------
|
| These values are copied to installed_packages.settings on install and are
| editable from the HRM Settings page. Structural masters (departments,
| designations, branches, employment types, salary grades, shifts) have
| their own tables/CRUD and are managed from dedicated HRM Settings tabs,
| not stored here.
|
*/

return [
    'general' => [
        'employee_id_prefix' => 'EMP',
        'default_branch_id' => null,
        'weekend_days' => ['sat', 'sun'],
    ],
    'employee' => [
        'default_probation_days' => 90,
        'default_notice_days' => 30,
    ],
    'attendance' => [
        'grace_minutes' => 10,
        'half_day_hours' => 4,
        'overtime_enabled' => true,
    ],
    'leave' => [
        'approval_flow' => 'manager_then_hr',
        'require_attachment_after_days' => 3,
    ],
    'payroll' => [
        'default_frequency' => 'monthly',
        'overtime_rate_multiplier' => 1.5,
        'deduct_half_days' => true,
        'auto_create_expense' => true,
        'auto_generate_drafts' => false,
    ],
    'notifications' => [
        'probation_expiry_days_before' => 7,
        'contract_expiry_days_before' => 14,
        'document_expiry_days_before' => 14,
    ],
];
