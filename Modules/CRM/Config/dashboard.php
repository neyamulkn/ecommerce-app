<?php

use Modules\CRM\Services\CrmDashboardService;

return [
    'provider' => CrmDashboardService::class,
    'label' => 'Lead pipeline',
    'permission' => 'crm-leads',
    'route' => '/admin/crm/leads',
];
