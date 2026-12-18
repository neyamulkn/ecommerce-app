<?php

return [
    'slug' => 'support-tickets',
    'name' => 'Support Tickets',
    'icon' => 'LifeBuoy',
    'route' => '/support-tickets',
    'page' => 'SupportTicketDashboard',
    'module_for' => 'admin',
    'sidebar_group' => 'COMMUNICATION',
    'sort_order' => 44,
    'children' => [

        [
            'slug' => 'support-tickets-dashboard',
            'name' => 'Dashboard',
            'icon' => 'LayoutDashboard',
            'route' => '/support-tickets',
            'page' => 'SupportTicketDashboard',
            'sort_order' => 1,
        ],

        [
            'slug' => 'support-tickets-list',
            'name' => 'All Tickets',
            'icon' => 'Inbox',
            'route' => '/support-tickets/tickets',
            'page' => 'SupportTicketList',
            'sort_order' => 2,
            'view_permission_name' => 'View Assigned/Created Support Tickets',
            'permissions' => [
                ['support-tickets-create',  'Create Ticket',         'create'],
                ['support-tickets-edit',    'Edit Ticket',           'edit'],
                ['support-tickets-delete',  'Delete Ticket',         'delete'],
                ['support-tickets-assign',  'Assign Ticket',         'assign'],
                ['support-tickets-status',  'Change Ticket Status',  'status'],
                ['support-tickets-reply',   'Reply to Ticket',       'reply'],
                ['support-tickets-manage',  'Manage All Tickets',    'manage'],
            ],
        ],

        [
            'slug' => 'support-tickets-my',
            'name' => 'My Tickets',
            'icon' => 'UserCheck',
            'route' => '/support-tickets/my-tickets',
            'page' => 'SupportTicketMyTickets',
            'sort_order' => 3,
        ],

        [
            'slug' => 'support-ticket-categories',
            'name' => 'Categories',
            'icon' => 'Tag',
            'route' => '/support-tickets/categories',
            'page' => 'SupportTicketCategories',
            'sort_order' => 4,
            'permissions' => [
                ['support-ticket-categories-create', 'Create Category', 'create'],
                ['support-ticket-categories-edit',   'Edit Category',   'edit'],
                ['support-ticket-categories-delete', 'Delete Category', 'delete'],
            ],
        ],

        [
            'slug' => 'support-tickets-reports',
            'name' => 'Reports',
            'icon' => 'ChartColumn',
            'route' => '/support-tickets/reports',
            'page' => 'SupportTicketReports',
            'sort_order' => 5,
        ],

        [
            'slug' => 'support-tickets-settings',
            'name' => 'Settings',
            'icon' => 'Settings',
            'route' => '/support-tickets/settings',
            'page' => 'SupportTicketSettings',
            'sort_order' => 6,
            'permissions' => [
                ['support-tickets-settings-edit', 'Edit Support Ticket Settings', 'edit'],
            ],
        ],
    ],
];
