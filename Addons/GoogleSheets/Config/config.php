<?php

return [
    // CRM lead fields a sheet column can be mapped to. `custom` stores the value in
    // the lead custom_fields under the key chosen in the mapping row.
    'lead_fields' => [
        'name' => 'Name',
        'email' => 'Email',
        'phone' => 'Phone',
        'whatsapp_number' => 'WhatsApp Number',
        'company_name' => 'Company Name',
        'website' => 'Website',
        'country' => 'Country',
        'state' => 'State',
        'city' => 'City',
        'address' => 'Address',
        'subject' => 'Subject',
        'description' => 'Description / Message',
        'priority' => 'Priority',
        'interested_module' => 'Interested Service (comma separated)',
        'tags' => 'Tags (comma separated)',
        'estimated_deal_value' => 'Estimated Deal Value',
        'expected_closing_date' => 'Expected Closing Date',
        'custom' => 'Custom Field',
    ],

    // Fields that join every mapped column instead of the last one winning.
    'joinable_fields' => ['name', 'description', 'address', 'subject'],

    'priorities' => ['low', 'medium', 'high', 'urgent'],

    // Where CRM keeps its "Interested Service" choices (setting_options module/group).
    'interested_services' => ['module' => 'crm', 'group' => 'interested_services'],

    'default_lead_source' => 'Google Sheets',

    // Columns the Apps Script adds that should never become lead data.
    'ignored_columns' => ['Timestamp'],
];
