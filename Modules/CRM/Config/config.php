<?php

use Modules\CRM\Models\CrmLead;

return [
    /*
    |--------------------------------------------------------------------------
    | CRM Module Configuration
    |--------------------------------------------------------------------------
    |
    | Keep developer/system behavior here. Values in this file are not managed
    | from the admin settings page.
    |
    */
    'name' => 'CRM',
    'settings_ui' => 'page',
    'settings_page' => 'crm/settings',

    'features' => [
        'dashboard' => true,
        'customers' => true,
        'leads' => true,
        'follow_ups' => true,
        'tasks' => true,
        'notes' => true,
        'documents' => true,
        'pipeline' => true,
        'calendar' => true,
        'reports' => true,
        'auto_assignment' => true,
    ],

    'selectable_records' => [
        'lead' => [
            'name' => 'Lead',
            'model' => CrmLead::class,
            'related_key' => 'lead',
            'related_type' => 'crm_lead',
            'module_key' => 'crm',
            'url' => '/admin/crm/leads/{id}',
            'search' => ['lead_code', 'name', 'company_name', 'email', 'phone', 'subject'],
            'label' => ['name', 'company_name', 'subject'],
            'description' => ['lead_code', 'email', 'phone'],
        ],
    ],

    'customer_profile' => [
        /*
        |--------------------------------------------------------------------------
        | Dynamic Customer Profile Sections
        |--------------------------------------------------------------------------
        |
        | Add optional form sections here. Sections render automatically when at
        | least one listed module is enabled. Omit modules to show a section for
        | every project. Omit customer_types to show for every customer type.
        | Fields save to customers.custom_fields by default.
        |
        */
        'optional_sections' => [
            'personal_profile' => [
                'title' => 'Individual Profile',
                'modules' => ['crm-personal-profile', 'loyalty', 'ecommerce'],
                'customer_types' => ['individual'],
                'fields' => [
                    [
                        'name' => 'date_of_birth',
                        'label' => 'Date of Birth',
                        'type' => 'date',
                    ],
                ],
            ],
        ],
    ],
];
