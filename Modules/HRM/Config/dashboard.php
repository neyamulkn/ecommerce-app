<?php

use Modules\HRM\Services\DashboardService;

return [
    'provider' => DashboardService::class,
    'label' => 'Team attendance',
    'permission' => 'hrm-dashboard',
    'route' => '/admin/hrm',
];
