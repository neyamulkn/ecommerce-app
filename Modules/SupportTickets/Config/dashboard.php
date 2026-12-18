<?php

use Modules\SupportTickets\Services\SupportTicketDashboardService;

return [
    'provider' => SupportTicketDashboardService::class,
    'label' => 'Customer support',
    'permission' => 'support-tickets-list',
    'route' => '/admin/support-tickets/tickets',
];
