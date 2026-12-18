<?php

namespace Database\Seeders;

use App\Models\Module;
use App\Models\Permission;
use App\Services\CacheManagementService;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;

class ModuleSeeder extends Seeder
{
    private const OVERVIEW = 'OVERVIEW';

    private const BUSINESS = 'BUSINESS MANAGEMENT';

    private const FINANCE = 'FINANCE & ACCOUNTS';

    private const COMMUNICATION = 'COMMUNICATION';

    private const AGENCY = 'ADMINISTRATION';

    private const SYSTEM = 'SYSTEM';

    /**
     * Where every top-level menu sits in the sidebar: its group and its place in the list.
     *
     * Menus that belong to a package (CRM, Ecommerce, Marketing, …) are listed too, so the whole sidebar
     * can be read here. Their own Config/menus.php carries the same group, order and name,
     * because a package writes its menu again whenever it is installed or updated.
     */
    private const SIDEBAR_LAYOUT = [
        'admin' => ['sidebar_group' => self::OVERVIEW, 'sort_order' => 1],
        'notifications' => ['sidebar_group' => self::OVERVIEW, 'sort_order' => 2],
        'reports' => ['sidebar_group' => self::OVERVIEW, 'sort_order' => 3],

        'ecommerce' => ['sidebar_group' => self::BUSINESS, 'sort_order' => 9],
        'sales-quotation' => ['sidebar_group' => self::BUSINESS, 'sort_order' => 10],
        'crm' => ['sidebar_group' => self::BUSINESS, 'sort_order' => 11, 'name' => 'CRM & Leads'],
        'customers' => ['sidebar_group' => self::BUSINESS, 'sort_order' => 12],
        'task-management' => ['sidebar_group' => self::BUSINESS, 'sort_order' => 17],

        'accounts-finance' => ['sidebar_group' => self::FINANCE, 'sort_order' => 30],
        'transactions' => ['sidebar_group' => self::FINANCE, 'sort_order' => 31],

        'conversations' => ['sidebar_group' => self::COMMUNICATION, 'sort_order' => 40],
        'marketing' => ['sidebar_group' => self::COMMUNICATION, 'sort_order' => 41],
        'contacts' => ['sidebar_group' => self::COMMUNICATION, 'sort_order' => 43],
        'support-tickets' => ['sidebar_group' => self::COMMUNICATION, 'sort_order' => 44],

        'users-roles' => ['sidebar_group' => self::AGENCY, 'sort_order' => 50],
        'hrm' => ['sidebar_group' => self::AGENCY, 'sort_order' => 51],
        'content-management' => ['sidebar_group' => self::AGENCY, 'sort_order' => 52],
        'multi-language' => ['sidebar_group' => self::AGENCY, 'sort_order' => 54],
        'document-intelligence' => ['sidebar_group' => self::AGENCY, 'sort_order' => 56],
        'settings' => ['sidebar_group' => self::AGENCY, 'sort_order' => 57],
        'module-manager' => ['sidebar_group' => self::AGENCY, 'sort_order' => 58],

        // Not shown in the sidebar; reached from inside other pages.
        'tools-utilities' => ['sidebar_group' => self::SYSTEM, 'sort_order' => 70],
        'attributes' => ['sidebar_group' => self::SYSTEM, 'sort_order' => 71],
        'features' => ['sidebar_group' => self::SYSTEM, 'sort_order' => 72],
        'categories' => ['sidebar_group' => self::SYSTEM, 'sort_order' => 73],
        'locations' => ['sidebar_group' => self::SYSTEM, 'sort_order' => 74],
    ];

    public function run(): void
    {
        $modules = [
            $this->singleModule('admin', 'Dashboard', 'Home', '/', 'Dashboard',
                permissions: [
                    ['admin', 'View Dashboard', 'view'],
                ],
                options: [
                    'sidebar_group' => self::OVERVIEW,
                    'sort_order' => 1,
                ]
            ),

            $this->groupModule('reports', 'Reports', 'ChartBar', [
                ['profit-loss-report', 'Profit & Loss Report', 'ChartColumn'],
                ['staff-performance-report', 'Staff Performance', 'ChartLine', '/staff-performance', 'StaffPerformance'],
            ], ['sidebar_group' => self::OVERVIEW, 'sort_order' => 3]),

            $this->groupModule('sales-quotation', 'Sales & Quotations', 'BriefcaseBusiness', [
                $this->submodule('customer-audiences', 'Customer Audiences', 'UsersRound', '/customer-audiences', 'CustomerAudiences', permissions: [
                    ['customer-audiences-create', 'Create Customer Audience', 'create'],
                    ['customer-audiences-edit', 'Edit Customer Audience', 'edit'],
                    ['customer-audiences-delete', 'Delete Customer Audience', 'delete'],
                ], showInSidebar: false),
                $this->submodule('proposals', 'Proposals', 'ClipboardList', '/proposals', 'Proposals', viewPermissionName: 'View Assigned/Created Proposals', permissions: [
                    ['proposals-view-all', 'View All Proposals', 'view'],
                    ['proposals-create', 'Create Proposal', 'create'],
                    ['proposals-edit', 'Edit and Manage Proposal', 'edit'],
                    ['proposals-delete', 'Delete Proposal', 'delete'],
                ]),
                $this->submodule('quotations', 'Quotations', 'FileText', viewPermissionName: 'View Assigned/Created Quotations', permissions: [
                    ['quotations-view-all', 'View All Quotations', 'view'],
                    ['quotations-create', 'Create Quotation', 'create'],
                    ['quotations-edit', 'Edit and Manage Quotation', 'edit'],
                    ['quotations-delete', 'Delete Quotation', 'delete'],
                ]),
                $this->submodule('invoices', 'Invoices', 'ReceiptText', viewPermissionName: 'View Created/Related Invoices', permissions: [
                    ['invoices-view-all', 'View All Invoices', 'view'],
                    ['invoices-create', 'Create Invoice', 'create'],
                    ['invoices-edit', 'Edit and Manage Invoice', 'edit'],
                    ['invoices-delete', 'Delete Invoice', 'delete'],
                    ['invoices-collect-payment', 'Collect Invoice Payment', 'collect_payment'],
                ]),
            ], ['sidebar_group' => self::BUSINESS, 'sort_order' => 10]),

            $this->singleModule('customers', 'Customers', 'Users', '/customers',
                permissions: [
                    ['customers', 'View Assigned/Created Customers', 'view'],
                    ['customers-view-all', 'View All Customers', 'view'],
                    ['customers-create', 'Create Customer', 'create'],
                    ['customers-edit', 'Edit and Manage Customer', 'edit'],
                    ['customers-delete', 'Delete Customer', 'delete'],
                    ['customers-import', 'Import Customers', 'import'],
                    ['customers-export', 'Export Customers', 'export'],
                    ['customers-documents-upload', 'Upload Customer Documents', 'upload'],
                    ['customers-store-credit-adjust', 'Adjust Customer Store Credit', 'adjust_credit'],
                ],
                options: ['sidebar_group' => self::BUSINESS, 'sort_order' => 12]
            ),

            $this->groupModule('accounts-finance', 'Accounts', 'Landmark', [
                ['accounts-dashboard', 'Dashboard', 'LayoutDashboard'],
                ['expenses', 'Expenses', 'TrendingDown', 'permissions' => [
                    ['expenses-create', 'Create Expense', 'create'],
                    ['expenses-edit', 'Edit Expense', 'edit'],
                    ['expenses-delete', 'Delete Expense', 'delete'],
                    ['expenses-approve', 'Approve Expense', 'approve'],
                    ['expenses-cancel', 'Cancel Expense', 'cancel'],
                    ['expenses-pay', 'Record Expense Payment', 'pay'],
                ]],
                // Who the business pays and what it has paid them. The Supplier Management module
                // (when installed) handles the service side of the same suppliers.
                ['suppliers', 'Suppliers', 'Building2', 'permissions' => [
                    ['supplier.create', 'Create Supplier', 'create'],
                    ['supplier.update', 'Update Supplier', 'update'],
                    ['supplier.delete', 'Delete Supplier', 'delete'],
                ]],
                ['supplier-payments', 'Supplier Payments', 'Building', 'permissions' => [
                    ['supplier-payments-pay', 'Record Supplier Payment', 'pay'],
                ]],
                ['expense-categories', 'Expense Categories', 'Tags', '/expense-categories', 'ExpenseCategories',
                    'show_in_sidebar' => false,
                    'permissions' => [
                        ['expense-categories-create', 'Create Expense Category', 'create'],
                        ['expense-categories-edit', 'Edit Expense Category', 'edit'],
                        ['expense-categories-delete', 'Delete Expense Category', 'delete'],
                    ],
                ],
                ['refunds', 'Refunds', 'RotateCcw', 'permissions' => [
                    ['refunds-process', 'Process Refund', 'refund'],
                ]],
                ['finance-settings', 'Finance Settings', 'Settings', 'permissions' => [
                    ['finance-settings-edit', 'Edit Finance Settings', 'edit'],
                ]],

                // Reserved for the future accounting ledger; keep legacy menu records hidden.
                // ['chart-of-accounts', 'Chart of Accounts', 'ListTree', 'show_in_sidebar' => false, 'is_active' => false],
                // ['journal-entries', 'Journal Entries', 'BookOpen', 'show_in_sidebar' => false, 'is_active' => false],
                // ['general-ledger', 'General Ledger', 'ScrollText', 'show_in_sidebar' => false, 'is_active' => false],

            ], ['sidebar_group' => self::FINANCE, 'sort_order' => 30]),

            $this->singleModule('transactions', 'Transactions', 'CreditCard', '/transactions',
                permissions: [
                    ['transactions', 'View Transactions', 'view'],
                    ['transactions-void', 'Cancel Payment', 'void'],
                    ['transactions-delete', 'Delete Cancelled Transaction', 'delete'],
                ],
                options: ['sidebar_group' => self::FINANCE, 'sort_order' => 31]
            ),

            $this->singleModule('attributes', 'Attributes', 'ListChecks', '/attributes',
                permissions: [
                    ['attributes', 'View Shared Attributes', 'view'],
                    ['attributes-add', 'Add Shared Attributes', 'add'],
                    ['attributes-edit', 'Edit Shared Attributes', 'edit'],
                    ['attributes-delete', 'Delete Shared Attributes', 'delete'],
                ],
                options: [
                    'show_in_sidebar' => false,
                    'sidebar_group' => self::SYSTEM,
                    'sort_order' => 71,
                ]
            ),

            $this->singleModule('features', 'Features', 'Sparkles', '/features',
                permissions: [
                    ['features', 'View Shared Features', 'view'],
                    ['features-add', 'Add Shared Features', 'add'],
                    ['features-edit', 'Edit Shared Features', 'edit'],
                    ['features-delete', 'Delete Shared Features', 'delete'],
                ],
                options: [
                    'show_in_sidebar' => false,
                    'sidebar_group' => self::SYSTEM,
                    'sort_order' => 72,
                ]
            ),

            $this->singleModule('categories', 'Categories', 'Tags', '/categories',
                permissions: [
                    ['categories', 'View Shared Categories', 'view'],
                    ['categories-add', 'Add Shared Categories', 'add'],
                    ['categories-edit', 'Edit Shared Categories', 'edit'],
                    ['categories-delete', 'Delete Shared Categories', 'delete'],
                ],
                options: [
                    'show_in_sidebar' => false,
                    'sidebar_group' => self::SYSTEM,
                    'sort_order' => 73,
                ]
            ),

            $this->singleModule('locations', 'Locations', 'MapPin', '/locations',
                permissions: [
                    ['locations', 'View Shared Locations', 'view'],
                    ['locations-add', 'Add Shared Locations', 'add'],
                    ['locations-edit', 'Edit Shared Locations', 'edit'],
                    ['locations-delete', 'Delete Shared Locations', 'delete'],
                ],
                options: [
                    'show_in_sidebar' => false,
                    'sidebar_group' => self::SYSTEM,
                    'sort_order' => 74,
                ]
            ),


            $this->singleModule('contacts', 'Customer Enquiries', 'Inbox', '/inbox', 'InboxPage',
                permissions: [
                    ['contacts-view-all', 'View All Customer Enquiries', 'view'],
                    ['contacts-edit', 'Edit Customer Enquiry Notes', 'edit'],
                    ['contacts-status', 'Change Customer Enquiry Status', 'status'],
                    ['contacts-delete', 'Delete Customer Enquiries', 'delete'],
                ],
                options: ['sidebar_group' => self::COMMUNICATION, 'sort_order' => 43]
            ),

            $this->singleModule('notifications', 'Notifications', 'Bell', '/notifications', 'NotificationCenter',
                options: ['sidebar_group' => self::OVERVIEW, 'sort_order' => 2]
            ),

            $this->groupModule('content-management', 'Website & CMS', 'Globe', [
                $this->submodule('page-list', 'Pages', 'File', '/pages', 'PageList', permissions: [
                    ['page-create', 'Create Pages', 'create'],
                    ['page-edit', 'Edit Pages', 'edit'],
                    ['page-delete', 'Delete Pages', 'delete'],
                    ['page-status', 'Change Page Status', 'status'],
                ]),
                $this->submodule(
                    'details-templates',
                    'Details Templates',
                    'LayoutTemplate',
                    '/details-templates',
                    'DetailsTemplateList',
                    permissions: [
                        ['details-templates-create', 'Create Details Template', 'create'],
                        ['details-templates-edit', 'Edit Details Template', 'edit'],
                        ['details-templates-delete', 'Delete Details Template', 'delete'],
                    ],
                    showInSidebar: false,
                ),
                $this->submodule('menu', 'Menu Builder', 'Frame', '/menu', 'MenuBuilder', permissions: [
                    ['menu-create', 'Create Menu', 'create'],
                    ['menu-edit', 'Edit Menu', 'edit'],
                    ['menu-delete', 'Delete Menu', 'delete'],
                ]),
                $this->submodule('themes', 'Themes', 'Palette', '/themes', 'ThemeManager', permissions: [
                    ['themes-manage', 'Activate and Install Themes', 'manage'],
                ]),
                // The public website's look, moved out of General Settings: one link in the sidebar,
                // its parts shown as tabs under the top bar. Saving them still needs settings-edit.
                $this->submodule('theme-settings', 'Theme Settings', 'Palette', '', submenuLayout: 'tabs', children: [
                    $this->submodule('theme-settings-theme', 'Theme', 'Palette', '/theme-settings?tab=theme'),
                    $this->submodule('theme-settings-header-footer', 'Header & Footer', 'LayoutTemplate', '/theme-settings?tab=header-footer'),
                    $this->submodule('theme-settings-seo', 'SEO', 'Search', '/theme-settings?tab=seo'),
                ]),
                $this->submodule('media-list', 'Media Library', 'Images', '/media/library', 'MediaManager', permissions: [
                    ['media-view_own', 'View Own Media', 'view'],
                    ['media-view_all', 'View All Media', 'view'],

                    ['media-upload', 'Upload Media', 'create'],
                    ['media-edit', 'Edit Media', 'edit'],

                    ['media-delete_own', 'Delete Own Media', 'delete'],
                    ['media-delete_all', 'Delete All Media', 'delete'],

                    ['media-create_folder', 'Create Folder', 'create'],
                    ['media-edit_folder', 'Edit Folder', 'edit'],
                    ['media-delete_folder', 'Delete Folder', 'delete'],

                    ['media-move', 'Move Media', 'move'],
                    ['media-copy', 'Copy Media', 'copy'],
                    ['media-download', 'Download Media', 'download'],
                    ['media-share', 'Share Media', 'share'],

                    ['media-view_trash', 'View Trash', 'view'],
                    ['media-restore', 'Restore Media', 'restore'],
                    ['media-force_delete', 'Permanently Delete Media', 'delete'],

                    ['media-bulk_delete', 'Bulk Delete Media', 'delete'],
                    ['media-bulk_move', 'Bulk Move Media', 'move'],
                ]),

                $this->submodule('reviews', 'Reviews', 'Star', '/reviews', 'ReviewList', permissions: [
                    ['reviews-moderate', 'Approve or Reject Reviews', 'status'],
                    ['reviews-reply', 'Reply to Reviews', 'edit'],
                    ['reviews-delete', 'Delete Reviews', 'delete'],
                ]),
                $this->submodule('testimonials', 'Testimonials', 'MessageSquareQuote', permissions: [
                    ['testimonials-create', 'Create Testimonials', 'create'],
                    ['testimonials-edit', 'Edit Testimonials', 'edit'],
                    ['testimonials-delete', 'Delete Testimonials', 'delete'],
                ], showInSidebar: false),
                $this->submodule('faq', 'FAQ', 'CircleHelp', permissions: [
                    ['faq-create', 'Create FAQs', 'create'],
                    ['faq-edit', 'Edit FAQs', 'edit'],
                    ['faq-delete', 'Delete FAQs', 'delete'],
                ], showInSidebar: false),
                // One "Blogs" link in the sidebar; its pages show as tabs under the top bar.
                $this->submodule('blogs', 'Blogs', 'Newspaper', '', submenuLayout: 'tabs', children: [
                    ['all-blogs', 'All Blogs', 'Newspaper', 'permissions' => [
                        ['blog-posts-edit', 'Edit Blog Posts', 'edit'],
                        ['blog-posts-delete', 'Delete Blog Posts', 'delete'],
                    ]],
                    ['add-new-blog', 'Add New Blog', 'Plus'],
                    ['blog-categories', 'Blog Categories', 'Tags', 'permissions' => [
                        ['blog-categories-manage', 'Manage Blog Categories', 'manage'],
                    ]],
                    ['blog-comments', 'Comments', 'MessageSquare', 'show_in_sidebar' => false, 'permissions' => [
                        ['blog-comments-moderate', 'Moderate Blog Comments', 'manage'],
                        ['blog-comments-delete', 'Delete Blog Comments', 'delete'],
                    ]],
                    ['blog-authors', 'Authors', 'Users', 'show_in_sidebar' => false],
                    ['blog-settings', 'Blog Settings', 'Settings', 'show_in_sidebar' => false, 'permissions' => [
                        ['blog-settings-edit', 'Edit Blog Settings', 'edit'],
                    ]],
                ]),
            ], ['sidebar_group' => self::AGENCY, 'sort_order' => 52]),

            // $this->groupModule('reports-analytics', 'Reports & Analytics', 'ChartBar', [
            //     ['dashboard-analytics', 'Dashboard Analytics', 'LayoutDashboard'],
            //     ['sales-report', 'Sales Report', 'ChartColumn'],
            //     ['customer-report', 'Customer Report', 'Users'],
            //     ['revenue-report', 'Revenue Report', 'ChartNoAxesCombined'],
            //     ['staff-performance-report', 'Staff Performance', 'ChartLine', '/staff-performance', 'StaffPerformance'],
            // ], ['sidebar_group' => 'REPORTS & ANALYTICS', 'sort_order' => 20]),

            $this->groupModule('multi-language', 'Multi-Language', 'Languages', [
                $this->submodule('languages', 'Language List', 'Globe', '/languages', 'Languages', permissions: [
                    ['languages-create', 'Create Languages', 'create'],
                    ['languages-edit', 'Edit Languages', 'edit'],
                    ['languages-delete', 'Delete Languages', 'delete'],
                    ['languages-status', 'Change Language Status', 'status'],
                ]),
                $this->submodule('translation', 'Translation', 'Languages', '/languages/translations', 'Translations', permissions: [
                    ['translation-edit', 'Create and Edit Translations', 'edit'],
                    ['translation-delete', 'Delete Translations', 'delete'],
                    ['translation-import', 'Import Translations', 'import'],
                    ['translation-export', 'Export Translations', 'export'],
                    ['translation-auto-translate', 'Run Automatic Translation', 'auto_translate'],
                    ['translation-settings', 'Manage Translation Provider Settings', 'settings'],
                ]),
            ], ['sidebar_group' => self::AGENCY, 'sort_order' => 54]),

            $this->singleModule('settings', 'General Settings', 'Settings', '/settings', 'SettingPage',
                permissions: [
                    ['settings', 'View Settings', 'view'],
                    ['settings-edit', 'Edit Settings', 'edit'],
                ],
                options: ['sidebar_group' => self::AGENCY, 'sort_order' => 57]
            ),

            $this->groupModule('users-roles', 'Staff & Roles', 'Users', [
                $this->submodule('user-list', 'Staffs', 'UserCog', '/users', 'UserList', permissions: [
                    ['user-create', 'Create User', 'create'],
                    ['user-edit', 'Edit User', 'edit'],
                    ['user-delete', 'Delete User', 'delete'],
                    ['user-status', 'Change User Status', 'status'],
                    ['user-reset-password', 'Reset User Password', 'reset_password'],
                    ['user-assign-role', 'Assign User Roles', 'assign_role'],
                ]),
                $this->submodule('team-list', 'Teams', 'UsersRound', '/teams', 'TeamList', permissions: [
                    ['team-create', 'Create Team', 'create'],
                    ['team-edit', 'Edit Team', 'edit'],
                    ['team-delete', 'Delete Team', 'delete'],
                    ['team-assign-members', 'Assign Team Members', 'assign'],
                ]),
                $this->submodule('role-list', 'Roles & Permissions', 'Shield', '/roles', 'RoleList', permissions: [
                    ['role-create', 'Create Role', 'create'],
                    ['role-edit', 'Edit Role', 'edit'],
                    ['role-delete', 'Delete Role', 'delete'],
                    ['role-status', 'Change Role Status', 'status'],
                ]),
                ['activity-logs', 'Activity Logs', 'History', '/activity-logs'],
            ], ['sidebar_group' => self::AGENCY, 'sort_order' => 50]),

            // $this->groupModule('integrations', 'Integrations', 'Plug', [
            //     ['integration-payment-gateways', 'Payment Gateways', 'CreditCard', 'permissions' => [
            //         ['integration-payment-gateways-edit', 'Edit Payment Gateways', 'edit'],
            //         ['integration-payment-gateways-test', 'Test Payment Gateways', 'test'],
            //     ]],
            //     ['google-analytics', 'Google Analytics', 'ChartSpline', 'permissions' => [
            //         ['google-analytics-edit', 'Edit Google Analytics', 'edit'],
            //     ]],
            //     ['facebook-pixel', 'Facebook Pixel', 'Facebook', 'permissions' => [
            //         ['facebook-pixel-edit', 'Edit Facebook Pixel', 'edit'],
            //     ]],
            //     ['api-settings', 'API Settings', 'Braces', 'permissions' => [
            //         ['api-settings-edit', 'Edit API Settings', 'edit'],
            //         ['api-settings-rotate-key', 'Rotate API Credentials', 'rotate_key'],
            //     ]],
            // ], ['sidebar_group' => 'SETTINGS', 'sort_order' => 26]),

            $this->singleModule('module-manager', 'Modules & Add-ons', 'PackageCheck', '/modules-addons', 'ModuleManager',
                permissions: [
                    ['module-manager', 'View Modules & Add-ons', 'view'],
                    ['module-manager-manage', 'Install and Manage Modules & Add-ons', 'manage'],
                ],
                options: ['sidebar_group' => self::AGENCY, 'sort_order' => 58]
            ),

            $this->groupModule('tools-utilities', 'Tools & Utilities', 'Wrench', [
                $this->submodule('short-links', 'Short Links', 'Link2', '/short-links', 'ShortLinks', permissions: [
                    ['short-links-create', 'Create Short Links', 'create'],
                    ['short-links-edit', 'Enable or Disable Short Links', 'edit'],
                    ['short-links-delete', 'Delete Short Links', 'delete'],
                ], showInSidebar: false),
                $this->submodule('backup', 'Backup', 'DatabaseBackup', '', permissions: [
                    ['backup-view', 'View Backups', 'view'],
                    ['backup-create', 'Create Backups', 'create'],
                    ['backup-download', 'Download Backups', 'download'],
                    ['backup-cancel', 'Cancel Backups', 'cancel'],
                    ['backup-delete', 'Delete Backups', 'delete'],
                    ['backup-restore', 'Restore Backups', 'restore'],
                    ['backup-settings', 'Manage Backup Settings', 'settings'],
                ], showInSidebar: false),
                $this->submodule('queue-manager', 'Background Jobs', 'ListRestart', '', permissions: [
                    ['queue-manager-manage', 'Manage Queue & Workers', 'manage'],
                ], showInSidebar: false),
                // $this->submodule('sidebar-menu-manager', 'Sidebar Menu Manager', 'ListTree', '/module-manager/sidebar-menu', 'SidebarMenuManager', permissions: [
                //     ['sidebar-menu-manager', 'Manage Sidebar Menus', 'manage'],
                // ]),

            ], ['sidebar_group' => self::SYSTEM, 'sort_order' => 70, 'show_in_sidebar' => false]),
        ];

        DB::transaction(function () use ($modules): void {
            Module::query()->where('slug', 'blog-tags')->delete();
            Module::query()->where('slug', 'agent-performance-report')->update([
                'slug' => 'staff-performance-report',
                'name' => 'Staff Performance',
                'route' => '/staff-performance',
                'page' => 'StaffPerformance',
            ]);
            Permission::query()->where('permission_key', 'agent-performance-report')->update([
                'permission_key' => 'staff-performance-report',
                'name' => 'View Staff Performance',
            ]);

            $moduleBySlug = [];

            foreach ($modules as $index => $moduleData) {
                $module = Module::updateOrCreate(
                    ['slug' => $moduleData['slug']],
                    [
                        'parent_id' => null,
                        'name' => $moduleData['name'],
                        'icon' => $moduleData['icon'] ?? null,
                        'route' => $moduleData['route'] ?? null,
                        'page' => $moduleData['page'] ?? null,
                        'sort_order' => $moduleData['sort_order'] ?? $index + 1,
                        'sidebar_group' => $moduleData['sidebar_group'] ?? null,
                        'module_for' => 'admin',
                        'show_in_sidebar' => $moduleData['show_in_sidebar'] ?? true,
                        'submenu_layout' => $moduleData['submenu_layout'] ?? null,
                        'is_active' => $moduleData['is_active'] ?? true,
                    ]
                );

                $moduleBySlug[$module->slug] = $module;

                $this->seedSubmodules(
                    $module,
                    $moduleData['submodules'] ?? [],
                    $moduleData['sidebar_group'] ?? null,
                    $moduleBySlug
                );

                foreach ($moduleData['permissions'] ?? [] as $permissionData) {
                    $permissionKey = $permissionData['permission_key'];
                    $permissionModule = $moduleBySlug[$permissionData['module_slug'] ?? $permissionKey] ?? $module;

                    Permission::updateOrCreate(
                        ['permission_key' => $permissionKey],
                        [
                            'permission_key' => $permissionKey,
                            'module_id' => $permissionModule->id,
                            'name' => $permissionData['name'],
                            'action' => $permissionData['action'],
                            'status' => true,
                        ]
                    );
                }
            }

            $this->syncSidebarLayout();
            $this->grantThemeSettingsToSettingsRoles();

            // The core "Supplier Management" menu briefly grouped Suppliers and Supplier Payments.
            // Those are back under Accounts, and the name now belongs to the Supplier Management
            // module, so the empty group goes.
            $emptySupplierGroup = Module::query()
                ->whereNull('parent_id')
                ->where('slug', 'supplier-management')
                ->where('is_custom_item', false)
                ->first();

            if ($emptySupplierGroup && ! $emptySupplierGroup->children()->exists()) {
                $emptySupplierGroup->delete();
            }
        });

        $this->clearSidebarCache();
    }

    /**
     * Theme, Header & Footer and SEO used to be tabs of General Settings, open to anyone with the
     * "settings" permission. Their own menu entries need their own view permissions, so give those
     * to the same roles; nobody loses a page they could open before.
     */
    private function grantThemeSettingsToSettingsRoles(): void
    {
        $settingsPermissionId = Permission::query()->where('permission_key', 'settings')->value('id');
        $themePermissionIds = Permission::query()
            ->whereIn('permission_key', ['theme-settings-theme', 'theme-settings-header-footer', 'theme-settings-seo'])
            ->pluck('id');

        if (! $settingsPermissionId || $themePermissionIds->isEmpty()) {
            return;
        }

        $rows = DB::table('role_permissions')
            ->where('permission_id', $settingsPermissionId)
            ->pluck('role_id')
            ->crossJoin($themePermissionIds)
            ->map(fn (array $pair): array => [
                'role_id' => $pair[0],
                'permission_id' => $pair[1],
                'created_at' => now(),
                'updated_at' => now(),
            ])
            ->all();

        DB::table('role_permissions')->insertOrIgnore($rows);
    }

    private function syncSidebarLayout(): void
    {
        foreach (self::SIDEBAR_LAYOUT as $slug => $layout) {
            $root = Module::query()
                ->whereNull('parent_id')
                ->where('slug', $slug)
                ->first();

            if (! $root) {
                continue;
            }

            $root->update($layout);

            $pendingParentIds = [$root->id];

            while ($pendingParentIds !== []) {
                $childIds = Module::query()
                    ->whereIn('parent_id', $pendingParentIds)
                    ->pluck('id')
                    ->all();

                if ($childIds === []) {
                    break;
                }

                Module::query()->whereIn('id', $childIds)->update([
                    'sidebar_group' => $layout['sidebar_group'],
                ]);

                $pendingParentIds = $childIds;
            }
        }
    }

    private function singleModule(
        string $slug,
        string $name,
        string $icon,
        string $route,
        ?string $page = null,
        array $permissions = [],
        array $options = []
    ): array {
        return $this->groupModule($slug, $name, $icon, [], [
            'route' => $route,
            'page' => $page,
            'permissions' => $this->permissionGroup($slug, $permissions),
            ...$options,
        ]);
    }

    private function groupModule(string $slug, string $name, string $icon, array $items, array $options = []): array
    {
        $submodules = [];
        $permissions = [];

        foreach ($items as $item) {
            $itemPermissions = $item['permissions'] ?? [];

            $submodule = [
                'slug' => $item[0],
                'name' => $item[1],
                'icon' => $item[2] ?? 'Circle',
                'route' => $item[3] ?? '/'.$item[0],
                'page' => $item[4] ?? null,
                'sidebar_group' => $item['sidebar_group'] ?? null,
                'show_in_sidebar' => $item['show_in_sidebar'] ?? true,
                'submenu_layout' => $item['submenu_layout'] ?? null,
                'is_active' => $item['is_active'] ?? true,
            ];

            if (! empty($item['children'])) {
                $submodule['submodules'] = array_map(
                    fn (array $child): array => $this->normalizeSubmodule($child),
                    $item['children']
                );
            }

            $submodules[] = $submodule;

            // A menu that only groups other pages has no page of its own to grant.
            if (empty($item['children'])) {
                $permissions[] = $this->permission(
                    $item[0],
                    $item['view_permission_name'] ?? 'View '.$item[1],
                    'view',
                    $item[0],
                );
            }
            $permissions = array_merge($permissions, $this->permissionGroup($item[0], $itemPermissions));
            $permissions = array_merge($permissions, $this->collectSubmodulePermissions($item['children'] ?? []));
        }

        $permissions = array_merge($permissions, $options['permissions'] ?? []);

        return [
            'slug' => $slug,
            'name' => $name,
            'icon' => $icon,
            'route' => $options['route'] ?? null,
            'page' => $options['page'] ?? null,
            'sidebar_group' => $options['sidebar_group'] ?? null,
            'sort_order' => $options['sort_order'] ?? null,
            'submodules' => $submodules,
            'permissions' => $permissions,
            'show_in_sidebar' => $options['show_in_sidebar'] ?? true,
            'submenu_layout' => $options['submenu_layout'] ?? null,
            'is_active' => $options['is_active'] ?? true,
        ];
    }

    private function submodule(
        string $slug,
        string $name,
        string $icon,
        ?string $route = null,
        ?string $page = null,
        array $permissions = [],
        ?string $sidebarGroup = null,
        array $children = [],
        ?string $viewPermissionName = null,
        bool $showInSidebar = true,
        ?string $submenuLayout = null,
    ): array {
        return [
            0 => $slug,
            1 => $name,
            2 => $icon,
            3 => $route ?? '/'.$slug,
            4 => $page,
            'permissions' => $permissions,
            'view_permission_name' => $viewPermissionName,
            'sidebar_group' => $sidebarGroup,
            'children' => $children,
            'show_in_sidebar' => $showInSidebar,
            'submenu_layout' => $submenuLayout,
        ];
    }

    private function seedSubmodules(Module $parent, array $items, ?string $parentSidebarGroup, array &$moduleBySlug): void
    {
        foreach ($items as $index => $item) {
            $sidebarGroup = $item['sidebar_group'] ?? $parentSidebarGroup;

            $module = Module::updateOrCreate(
                ['slug' => $item['slug']],
                [
                    'parent_id' => $parent->id,
                    'name' => $item['name'],
                    'icon' => $item['icon'] ?? null,
                    'route' => $item['route'] ?? null,
                    'page' => $item['page'] ?? null,
                    'sort_order' => $index + 1,
                    'sidebar_group' => $sidebarGroup,
                    'module_for' => 'admin',
                    'show_in_sidebar' => $item['show_in_sidebar'] ?? true,
                    'submenu_layout' => $item['submenu_layout'] ?? null,
                    'is_active' => $item['is_active'] ?? true,
                ]
            );

            $moduleBySlug[$module->slug] = $module;

            $this->seedSubmodules($module, $item['submodules'] ?? [], $sidebarGroup, $moduleBySlug);
        }
    }

    private function normalizeSubmodule(array $item): array
    {
        $submodule = [
            'slug' => $item[0],
            'name' => $item[1],
            'icon' => $item[2] ?? 'Circle',
            'route' => $item[3] ?? '/'.$item[0],
            'page' => $item[4] ?? null,
            'sidebar_group' => $item['sidebar_group'] ?? null,
            'permissions' => $item['permissions'] ?? [],
            'show_in_sidebar' => $item['show_in_sidebar'] ?? true,
            'submenu_layout' => $item['submenu_layout'] ?? null,
            'is_active' => $item['is_active'] ?? true,
        ];

        if (! empty($item['children'])) {
            $submodule['submodules'] = array_map(
                fn (array $child): array => $this->normalizeSubmodule($child),
                $item['children']
            );
        }

        return $submodule;
    }

    private function collectSubmodulePermissions(array $items): array
    {
        $permissions = [];

        foreach ($items as $item) {
            $permissions[] = $this->permission(
                $item[0],
                $item['view_permission_name'] ?? 'View '.$item[1],
                'view',
                $item[0],
            );
            $permissions = array_merge(
                $permissions,
                $this->permissionGroup($item[0], $item['permissions'] ?? []),
                $this->collectSubmodulePermissions($item['children'] ?? [])
            );
        }

        return $permissions;
    }

    private function permission(string $permissionKey, string $name, string $action, ?string $moduleSlug = null): array
    {
        return array_filter([
            'permission_key' => $permissionKey,
            'name' => $name,
            'action' => $action,
            'module_slug' => $moduleSlug,
        ], fn ($value) => $value !== null);
    }

    private function permissionGroup(string $moduleSlug, array $permissions): array
    {
        return array_map(
            fn (array $permission): array => $this->permission($permission[0], $permission[1], $permission[2], $moduleSlug),
            $permissions
        );
    }

    private function clearSidebarCache(): void
    {
        CacheManagementService::refreshSidebarAccessCache();
    }
}
