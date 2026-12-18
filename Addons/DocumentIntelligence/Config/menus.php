<?php

return [
    'slug' => 'document-intelligence',
    'name' => 'Document Intelligence',
    'icon' => 'ScanLine',
    'route' => null,
    'page' => null,
    'module_for' => 'admin',
    'sidebar_group' => 'AGENCY SETTINGS',
    'sort_order' => 56,
    'children' => [
        [
            'slug' => 'document-intelligence-dashboard',
            'name' => 'Dashboard',
            'icon' => 'LayoutDashboard',
            'route' => '/document-intelligence',
            'page' => 'DocumentIntelligenceDashboard',
            'sort_order' => 1,
        ],
        [
            'slug' => 'document-intelligence-settings',
            'name' => 'OCR Settings',
            'icon' => 'Settings',
            'route' => '/document-intelligence/settings',
            'page' => 'OcrSettingsPage',
            'sort_order' => 2,
            'permissions' => [
                ['document-intelligence-settings-edit', 'Edit OCR Settings', 'edit'],
            ],
        ],
        [
            'slug' => 'document-intelligence-scan-history',
            'name' => 'Scan History',
            'icon' => 'History',
            'route' => '/document-intelligence/scans',
            'page' => 'ScanHistoryPage',
            'sort_order' => 3,
        ],
        [
            'slug' => 'document-intelligence-logs',
            'name' => 'Logs',
            'icon' => 'ScrollText',
            'route' => '/document-intelligence/logs',
            'page' => 'OcrLogsPage',
            'sort_order' => 4,
        ],
    ],
];
