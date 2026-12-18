<?php

use Modules\TaskManagement\Services\TaskManagementDashboardService;

return [
    'provider' => TaskManagementDashboardService::class,
    'label' => 'Task delivery',
    'permission' => 'task-management-tasks',
    'route' => '/admin/task-management/tasks',
];
