<?php

use App\Http\Controllers\Admin\Queue\QueueBatchController;
use App\Http\Controllers\Admin\Queue\QueueCredentialController;
use App\Http\Controllers\Admin\Queue\QueueDashboardController;
use App\Http\Controllers\Admin\Queue\QueueFailedJobController;
use App\Http\Controllers\Admin\Queue\QueueFeatureSettingController;
use App\Http\Controllers\Admin\Queue\QueueGlobalSettingController;
use App\Http\Controllers\Admin\Queue\QueueJobLogController;
use App\Http\Controllers\Admin\Queue\QueueScheduleController;
use App\Http\Controllers\Admin\Queue\QueueServerGuideController;
use App\Http\Controllers\Admin\Queue\QueueWorkerController;
use App\Http\Controllers\Api\V1\AccountsDashboardController;
use App\Http\Controllers\Api\V1\ActivityLogController;
use App\Http\Controllers\Api\V1\Admin\AttributeController;
use App\Http\Controllers\Api\V1\Admin\CategoryController;
use App\Http\Controllers\Api\V1\Admin\InboxAppearanceController;
use App\Http\Controllers\Api\V1\Admin\InboxAssignmentController;
use App\Http\Controllers\Api\V1\Admin\InboxController;
use App\Http\Controllers\Api\V1\Admin\InboxMessageController;
use App\Http\Controllers\Api\V1\Admin\LocationController;
use App\Http\Controllers\Api\V1\AdminAuthController;
use App\Http\Controllers\Api\V1\AdminCustomerStoreCreditController;
use App\Http\Controllers\Api\V1\AdminDashboardController;
use App\Http\Controllers\Api\V1\AdminStaffController;
use App\Http\Controllers\Api\V1\BackupController;
use App\Http\Controllers\Api\V1\BackupSettingController;
use App\Http\Controllers\Api\V1\BlogCategoryController;
use App\Http\Controllers\Api\V1\BlogCommentController;
use App\Http\Controllers\Api\V1\BlogPostController;
use App\Http\Controllers\Api\V1\BlogSettingsController;
use App\Http\Controllers\Api\V1\BuilderTemplateController;
use App\Http\Controllers\Api\V1\CacheManagementController;
use App\Http\Controllers\Api\V1\CommunicationAccountController;
use App\Http\Controllers\Api\V1\CommunicationProviderTemplateController;
use App\Http\Controllers\Api\V1\ContactFormController;
use App\Http\Controllers\Api\V1\CurrencyController;
use App\Http\Controllers\Api\V1\CustomerAudienceController;
use App\Http\Controllers\Api\V1\CustomerController;
use App\Http\Controllers\Api\V1\ExpenseCategoryController;
use App\Http\Controllers\Api\V1\ExpenseController;
use App\Http\Controllers\Api\V1\FaqController;
use App\Http\Controllers\Api\V1\FinanceSettingsController;
use App\Http\Controllers\Api\V1\HelperController;
use App\Http\Controllers\Api\V1\InvoiceController;
use App\Http\Controllers\Api\V1\LanguageController;
use App\Http\Controllers\Api\V1\MediaController;
use App\Http\Controllers\Api\V1\MediaSettingsController;
use App\Http\Controllers\Api\V1\MenuController;
use App\Http\Controllers\Api\V1\MenuItemController;
use App\Http\Controllers\Api\V1\ModuleController;
use App\Http\Controllers\Api\V1\NotificationController;
use App\Http\Controllers\Api\V1\NotificationRuleController;
use App\Http\Controllers\Api\V1\NotificationTemplateController;
use App\Http\Controllers\Api\V1\PackageManagerController;
use App\Http\Controllers\Api\V1\PageBuilderController;
use App\Http\Controllers\Api\V1\PageController;
use App\Http\Controllers\Api\V1\PaymentMethodController;
use App\Http\Controllers\Api\V1\PaymentTransactionController;
use App\Http\Controllers\Api\V1\ProfitLossReportController;
use App\Http\Controllers\Api\V1\ProposalController;
use App\Http\Controllers\Api\V1\QuotationController;
use App\Http\Controllers\Api\V1\RoleController;
use App\Http\Controllers\Api\V1\RolePermissionController;
use App\Http\Controllers\Api\V1\SettingOptionController;
use App\Http\Controllers\Api\V1\ShortLinkController;
use App\Http\Controllers\Api\V1\SidebarController;
use App\Http\Controllers\Api\V1\SiteSettingController;
use App\Http\Controllers\Api\V1\ThemeManagerController;
use App\Http\Controllers\Api\V1\StaffPerformanceController;
use App\Http\Controllers\Api\V1\SupplierController;
use App\Http\Controllers\Api\V1\SystemUpdateController;
use App\Http\Controllers\Api\V1\TeamController;
use App\Http\Controllers\Api\V1\TestimonialController;
use App\Http\Controllers\Api\V1\TranslationController;
use App\Http\Controllers\SeoController;
use App\Services\PublicStorageLinkService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Route;

Route::get('test', function () {
    return response()->json(['message' => 'API is working']);
});
Route::post('/login', [AdminAuthController::class, 'login']);
Route::post('/forgot-password', [AdminAuthController::class, 'forgotPassword'])->middleware('throttle:5,1');
Route::post('/reset-password', [AdminAuthController::class, 'resetPassword'])->middleware('throttle:5,1');

Route::get('/admin-settings/', [SiteSettingController::class, 'siteSettings']);
Route::get('/admin-settings/protected', [SiteSettingController::class, 'siteSettingsProtected'])->middleware('auth:sanctum');
Route::get('/currency-settings', [CurrencyController::class, 'publicSettings']);

Route::middleware('auth:sanctum')->group(function () {
    Route::get('/user', [AdminAuthController::class, 'user'])->name('admin.dashboard');
    Route::get('/admin-dashboard', AdminDashboardController::class)
        ->middleware('role.permission:admin');
    Route::get('/staff-performance', StaffPerformanceController::class)
        ->middleware('role.permission:staff-performance-report');
    Route::get('/sidebar-data', [SidebarController::class, 'index'])->name('admin.sidebar.index');
    Route::prefix('short-links')->controller(ShortLinkController::class)->group(function () {
        Route::get('/', 'index')->middleware('role.permission:short-links');
        Route::post('/', 'store')->middleware('role.permission:short-links-create');
        Route::post('/bulk-actions', 'bulkAction')->middleware('role.permission:short-links-edit,short-links-delete');
        Route::patch('/{shortLink}/status', 'updateStatus')->middleware('role.permission:short-links-edit');
        Route::delete('/{shortLink}', 'destroy')->middleware('role.permission:short-links-delete');
    });
    Route::post('/logout', [AdminAuthController::class, 'logout']);
    Route::get('/modules/options', [ModuleController::class, 'options']);
    Route::prefix('activity-logs')->controller(ActivityLogController::class)->middleware('role.permission:activity-logs')->group(function () {
        Route::get('/', 'index');
        Route::get('/summary', 'summary');
        Route::get('/export', 'export');
    });
    Route::get('/module-record-sources', [ModuleController::class, 'recordSources']);
    Route::get('/module-record/{moduleKey}/{resourceType}/{recordId}', [ModuleController::class, 'moduleRecord'])
        ->whereNumber('recordId');
    Route::get('/module-records/{moduleKey}/{resourceType}', [ModuleController::class, 'moduleRecords']);
    Route::get('/accounts-dashboard', AccountsDashboardController::class)
        ->middleware('role.permission:accounts-dashboard');
    Route::get('/profit-loss-report', ProfitLossReportController::class)
        ->middleware('role.permission:profit-loss-report');
    Route::post('/profit-loss-report/export', [ProfitLossReportController::class, 'export'])
        ->middleware(['role.permission:profit-loss-report', 'throttle:20,1']);
    Route::get('/finance-settings', [FinanceSettingsController::class, 'show'])
        ->middleware('role.permission:finance-settings');
    Route::put('/finance-settings', [FinanceSettingsController::class, 'update'])
        ->middleware('role.permission:finance-settings-edit');

    Route::prefix('settings')->controller(SiteSettingController::class)->middleware('role.permission:settings')->group(function () {
        Route::get('/timezones', 'timezones');
        Route::get('/general', 'general');
        Route::put('/general', 'updateGeneral')->middleware('role.permission:settings-edit');
        Route::get('/customer-portal', 'customerPortal');
        Route::put('/customer-portal', 'updateCustomerPortal')->middleware('role.permission:settings-edit');
        Route::get('/branding', 'branding');
        Route::put('/branding', 'updateBranding')->middleware('role.permission:settings-edit');
        Route::get('/social', 'social');
        Route::put('/social', 'updateSocial')->middleware('role.permission:settings-edit');
        Route::get('/analytics', 'analytics');
        Route::put('/analytics', 'updateAnalytics')->middleware('role.permission:settings-edit');
        Route::get('/theme', 'theme');
        Route::put('/theme', 'updateTheme')->middleware('role.permission:settings-edit');
        Route::get('/seo', 'seo');
        Route::put('/seo', 'updateSeo')->middleware('role.permission:settings-edit');
        Route::get('/sitemap', 'sitemap');
        Route::put('/sitemap', 'updateSitemap')->middleware('role.permission:settings-edit');
        Route::post('/sitemap/clear-cache', 'clearSitemapCache')->middleware('role.permission:settings-edit');
        Route::get('/realtime', 'realtime');
        Route::get('/realtime/client-config', 'realtimeClientConfig');
        Route::put('/realtime', 'updateRealtime')->middleware('role.permission:settings-edit');
        Route::get('/notifications', 'notifications');
        Route::patch('/notifications/rules', 'updateNotificationRule')->middleware('role.permission:settings-edit');
        Route::put('/notifications', 'updateNotifications')->middleware('role.permission:settings-edit');
    });

    Route::prefix('settings/communication-accounts')->controller(CommunicationAccountController::class)->group(function () {
        Route::get('/', 'index')->middleware('role.permission:settings');
        Route::get('/providers', 'providers')->middleware('role.permission:settings');
        Route::post('/', 'store')->middleware('role.permission:settings-edit');
        Route::post('/fallback/test-email', 'sendDefaultTestEmail')->middleware(['role.permission:settings-edit', 'throttle:5,1']);
        Route::put('/{communicationAccount}', 'update')->middleware('role.permission:settings-edit');
        Route::post('/{communicationAccount}/default', 'makeDefault')->middleware('role.permission:settings-edit');
        Route::post('/{communicationAccount}/test', 'test')->middleware('role.permission:settings-edit');
        Route::post('/{communicationAccount}/test-email', 'sendTestEmail')->middleware(['role.permission:settings-edit', 'throttle:5,1']);
        Route::post('/{communicationAccount}/test-sms', 'sendTestSms')->middleware(['role.permission:settings-edit', 'throttle:5,1']);
        Route::delete('/{communicationAccount}', 'destroy')->middleware('role.permission:settings-edit');
    });

    Route::prefix('settings/communication-provider-templates')->controller(CommunicationProviderTemplateController::class)->group(function () {
        Route::get('/', 'index')->middleware('role.permission:settings,settings-edit');
        Route::post('/', 'store')->middleware(['role.permission:settings-edit', 'throttle:20,1']);
        Route::post('/sync', 'sync')->middleware(['role.permission:settings-edit', 'throttle:10,1']);
        Route::post('/{communicationProviderTemplate}/default', 'makeDefault')
            ->middleware('role.permission:settings-edit')
            ->whereNumber('communicationProviderTemplate');
    });

    Route::prefix('settings/notification-templates')->controller(NotificationTemplateController::class)->group(function () {
        Route::get('/', 'index')->middleware('role.permission:settings,settings-edit');
        Route::get('/design', 'design')->middleware('role.permission:settings,settings-edit');
        Route::put('/design', 'updateDesign')->middleware('role.permission:settings-edit');
        Route::put('/{notificationTemplate}', 'update')
            ->middleware('role.permission:settings-edit')
            ->whereNumber('notificationTemplate');
    });

    // Which channels each message goes out on (Settings > Notifications > Rules).
    Route::prefix('settings/notification-rules')->controller(NotificationRuleController::class)->group(function () {
        Route::get('/', 'index')->middleware('role.permission:settings,settings-edit');
        Route::patch('/{notificationTemplate}/channel', 'toggle')
            ->middleware('role.permission:settings-edit')
            ->whereNumber('notificationTemplate');
        Route::put('/{notificationTemplate}/text', 'updateText')
            ->middleware('role.permission:settings-edit')
            ->whereNumber('notificationTemplate');
    });

    Route::prefix('settings/options')->controller(SettingOptionController::class)->group(function () {
        Route::get('/', 'index');
        Route::post('/', 'store');
        Route::put('/{option}', 'update');
        Route::delete('/{option}', 'destroy');
    });

    Route::prefix('settings/payment-methods')->controller(PaymentMethodController::class)->group(function () {
        Route::get('/', 'index');
        Route::get('/options', 'options');
        Route::post('/', 'store');
        Route::put('/reorder', 'reorder');
        Route::put('/{paymentMethod}', 'update');
        Route::delete('/{paymentMethod}', 'destroy');
    });

    Route::prefix('settings/currencies')->controller(CurrencyController::class)->group(function () {
        Route::get('/', 'index');
        Route::get('/options', 'options');
        Route::get('/rate-api', 'rateApiSettings');
        Route::put('/rate-api', 'updateRateApiSettings');
        Route::post('/sync-rates', 'syncRates')->middleware('throttle:6,1');
        Route::post('/', 'store');
        Route::put('/{currency}', 'update');
        Route::delete('/{currency}', 'destroy');
        Route::post('/{currency}/base', 'setBase');
    });

    Route::prefix('system-update')->controller(SystemUpdateController::class)->group(function () {
        Route::post('/rollback/{systemUpdate}', 'rollback');
    });

    Route::prefix('module-manager')->controller(PackageManagerController::class)->group(function () {
        Route::get('/', 'index')->middleware('role.permission:module-manager');
        Route::get('/{slug}/settings', 'settings')->middleware('role.permission:module-manager');
        Route::put('/{slug}/settings', 'updateSettings')->middleware('role.permission:module-manager-manage');
        Route::post('/{slug}/install', 'install')->middleware('role.permission:module-manager-manage');
        Route::post('/{slug}/enable', 'enable')->middleware('role.permission:module-manager-manage');
        Route::post('/{slug}/disable', 'disable')->middleware('role.permission:module-manager-manage');
        Route::post('/{slug}/update', 'update')->middleware('role.permission:module-manager-manage');
        Route::post('/{slug}/uninstall', 'uninstall')->middleware('role.permission:module-manager-manage');
    });

    Route::prefix('module-manager/sidebar-menu')->controller(SidebarController::class)->group(function () {
        Route::get('/', 'sidebarMenu')->middleware('role.permission:module-manager');
        Route::post('/', 'storeSidebarMenu')->middleware('role.permission:module-manager-manage');
        Route::put('/reorder', 'reorderSidebarMenu')->middleware('role.permission:module-manager-manage');
        Route::patch('/groups/rename', 'renameSidebarGroup')->middleware('role.permission:module-manager-manage');
        Route::put('/{module}', 'updateSidebarMenu')->middleware('role.permission:module-manager-manage');
        Route::delete('/{module}', 'destroySidebarMenu')->middleware('role.permission:module-manager-manage');
    });

    Route::prefix('theme-manager')->controller(ThemeManagerController::class)->group(function () {
        Route::get('/', 'index')->middleware('role.permission:themes');
        Route::get('/preview-url', 'previewUrl')->middleware('role.permission:themes');
        Route::post('/activate', 'activate')->middleware('role.permission:themes-manage');
        Route::post('/deactivate', 'deactivate')->middleware('role.permission:themes-manage');
        Route::post('/{slug}/uninstall', 'uninstall')->middleware('role.permission:themes-manage');
    });

    Route::prefix('addon-manager')->controller(PackageManagerController::class)->group(function () {
        Route::get('/', 'index')->middleware('role.permission:module-manager');
        Route::post('/{slug}/install', 'install')->middleware('role.permission:module-manager-manage');
        Route::post('/{slug}/enable', 'enable')->middleware('role.permission:module-manager-manage');
        Route::post('/{slug}/disable', 'disable')->middleware('role.permission:module-manager-manage');
        Route::post('/{slug}/update', 'update')->middleware('role.permission:module-manager-manage');
        Route::post('/{slug}/uninstall', 'uninstall')->middleware('role.permission:module-manager-manage');
    });

    Route::prefix('cache-management')->controller(CacheManagementController::class)->group(function () {
        Route::get('/status', 'status')->middleware(['role.permission:settings', 'throttle:30,1']);
        Route::post('/reset', 'reset')->middleware(['role.permission:settings-edit', 'throttle:6,1']);
    });

    Route::prefix('backups')->controller(BackupController::class)->group(function () {
        Route::get('/', 'index')->middleware('role.permission:backup-view');
        Route::post('/', 'store')->middleware('role.permission:backup-create');
        Route::get('/{backup}', 'show')->middleware('role.permission:backup-view');
        Route::get('/{backup}/download', 'download')->middleware('role.permission:backup-download');
        Route::delete('/{backup}', 'destroy')->middleware('role.permission:backup-delete');
        Route::post('/{backup}/cancel', 'cancel')->middleware('role.permission:backup-cancel');
        Route::post('/{backup}/restore', 'restore')->middleware('role.permission:backup-restore');
        Route::get('/{backup}/logs', 'logs')->middleware('role.permission:backup-view');
    });

    Route::prefix('queue')->middleware('role.permission:queue-manager')->group(function () {
        Route::get('/dashboard', QueueDashboardController::class);
        Route::post('/test-job', [QueueDashboardController::class, 'test'])->middleware(['role.permission:queue-manager-manage', 'throttle:10,1']);
        Route::get('/test-job/{testRunId}', [QueueDashboardController::class, 'testStatus'])
            ->whereUuid('testRunId')
            ->middleware('throttle:60,1');
        Route::get('/global-settings', [QueueGlobalSettingController::class, 'show']);
        Route::put('/global-settings', [QueueGlobalSettingController::class, 'update'])->middleware('role.permission:queue-manager-manage');
        Route::post('/clear-cache', [QueueGlobalSettingController::class, 'clearCache'])->middleware(['role.permission:queue-manager-manage', 'throttle:10,1']);
        Route::get('/features', [QueueFeatureSettingController::class, 'index']);
        Route::get('/features/discovered-jobs', [QueueFeatureSettingController::class, 'discoveredJobs']);
        Route::get('/failed-jobs', [QueueFailedJobController::class, 'index']);
        Route::post('/failed-jobs/retry-all', [QueueFailedJobController::class, 'retryAll'])->middleware(['role.permission:queue-manager-manage', 'throttle:5,1']);
        Route::post('/failed-jobs/retry-selected', [QueueFailedJobController::class, 'retrySelected'])->middleware(['role.permission:queue-manager-manage', 'throttle:10,1']);
        Route::delete('/failed-jobs/selected', [QueueFailedJobController::class, 'destroySelected'])->middleware('role.permission:queue-manager-manage');
        Route::delete('/failed-jobs', [QueueFailedJobController::class, 'flush'])->middleware('role.permission:queue-manager-manage');
        Route::post('/failed-jobs/{id}/retry', [QueueFailedJobController::class, 'retry'])->middleware(['role.permission:queue-manager-manage', 'throttle:10,1']);
        Route::delete('/failed-jobs/{id}', [QueueFailedJobController::class, 'destroy'])->middleware('role.permission:queue-manager-manage');
        Route::get('/job-logs', [QueueJobLogController::class, 'index']);
        Route::get('/workers', [QueueWorkerController::class, 'index']);
        Route::get('/server-guide', [QueueServerGuideController::class, 'index']);
        Route::post('/server/restart-workers', [QueueServerGuideController::class, 'runAction'])->middleware('role.permission:queue-manager-manage');
        Route::post('/server/run-action', [QueueServerGuideController::class, 'runAction'])->middleware('role.permission:queue-manager-manage');
        Route::get('/credentials', [QueueCredentialController::class, 'index']);
        Route::put('/credentials', [QueueCredentialController::class, 'update'])->middleware('role.permission:queue-manager-manage');
        Route::post('/credentials/test', [QueueCredentialController::class, 'test'])->middleware(['role.permission:queue-manager-manage', 'throttle:10,1']);
        Route::get('/batches', [QueueBatchController::class, 'index']);
        Route::post('/batches/{id}/cancel', [QueueBatchController::class, 'cancel'])->middleware('role.permission:queue-manager-manage');
        Route::get('/schedules', [QueueScheduleController::class, 'index']);
        Route::put('/schedules/{schedule}', [QueueScheduleController::class, 'update'])->middleware('role.permission:queue-manager-manage');
    });

    Route::controller(BackupSettingController::class)->group(function () {
        Route::get('/backup-settings', 'show')->middleware('role.permission:backup-settings');
        Route::put('/backup-settings', 'update')->middleware('role.permission:backup-settings');
    });

    Route::prefix('customer-audiences')->controller(CustomerAudienceController::class)->group(function () {
        Route::get('/', 'index')->middleware('role.permission:customer-audiences,ecommerce-audiences');
        Route::get('/metadata', 'metadata')->middleware('role.permission:customer-audiences,ecommerce-audiences');
        Route::get('/options', 'options')->middleware('role.permission:customer-audiences,ecommerce-audiences');
        Route::post('/preview', 'preview')->middleware('role.permission:customer-audiences,ecommerce-audiences');
        Route::post('/customer-candidates', 'customerCandidates')->middleware('role.permission:customer-audiences,ecommerce-audiences');
        Route::post('/', 'store')->middleware('role.permission:customer-audiences-create');
        Route::get('/{customerAudience}', 'show')->middleware('role.permission:customer-audiences,ecommerce-audiences');
        Route::put('/{customerAudience}', 'update')->middleware('role.permission:customer-audiences-edit');
        Route::delete('/{customerAudience}', 'destroy')->middleware('role.permission:customer-audiences-delete');
    });

    Route::prefix('customers')->controller(CustomerController::class)->middleware('role.permission:customers')->group(function () {
        Route::get('', 'index')->name('admin.customers.index');
        Route::get('/stats', 'stats')->name('admin.customers.stats');
        Route::get('/staff-options', [AdminStaffController::class, 'options'])
            ->middleware('role.permission:customers-create,customers-edit')
            ->name('admin.customers.staff-options');
        Route::get('/import-export/meta', 'importExportMeta')
            ->middleware('role.permission:customers-import,customers-export')
            ->name('admin.customers.import-export.meta');
        Route::get('/import-template', 'importTemplate')
            ->middleware('role.permission:customers-import')
            ->name('admin.customers.import-template');
        Route::post('/import/preview', 'previewImport')
            ->middleware(['role.permission:customers-import', 'throttle:20,1'])
            ->name('admin.customers.import.preview');
        Route::post('/import', 'importCustomers')
            ->middleware(['role.permission:customers-import', 'throttle:10,1'])
            ->name('admin.customers.import');
        Route::post('/export', 'exportCustomers')
            ->middleware(['role.permission:customers-export', 'throttle:20,1'])
            ->name('admin.customers.export');
        Route::get('/import-export/operations/active-import', 'activeCustomerImport')
            ->middleware('role.permission:customers-import')
            ->name('admin.customers.import-export.operations.active-import');
        Route::get('/import-export/operations/{operation}', 'importExportOperation')
            ->middleware('role.permission:customers-import,customers-export')
            ->name('admin.customers.import-export.operations.show');
        Route::post('/import-export/operations/{operation}/continue-export', 'continueCustomerExportSynchronously')
            ->middleware(['role.permission:customers-export', 'throttle:10,1'])
            ->name('admin.customers.import-export.operations.continue-export');
        Route::get('/import-export/operations/{operation}/download', 'downloadImportExportOperation')
            ->middleware(['role.permission:customers-import,customers-export', 'throttle:30,1'])
            ->name('admin.customers.import-export.operations.download');
        Route::get('/import-export/operations/{operation}/reports/{report}', 'downloadImportReport')
            ->middleware(['role.permission:customers-import', 'throttle:30,1'])
            ->name('admin.customers.import-export.operations.reports.download');
        Route::post('/import-export/operations/{operation}/confirm', 'confirmCustomerImport')
            ->middleware(['role.permission:customers-import', 'throttle:20,1'])
            ->name('admin.customers.import-export.operations.confirm');
        Route::post('/import-export/operations/{operation}/process', 'processCustomerImportBatch')
            ->middleware(['role.permission:customers-import', 'throttle:120,1'])
            ->name('admin.customers.import-export.operations.process');
        Route::post('/import-export/operations/{operation}/continue-in-browser', 'continueCustomerImportInBrowser')
            ->middleware(['role.permission:customers-import', 'throttle:20,1'])
            ->name('admin.customers.import-export.operations.continue-in-browser');
        Route::post('/store', 'store')->middleware('role.permission:customers-create')->name('admin.customers.store');
        Route::post('/bulk-actions', 'bulkAction')->name('admin.customers.bulk-actions');
        Route::put('/update/{customer}', 'update')->middleware('role.permission:customers-edit')->name('admin.customers.update');
        Route::delete('/delete/{customer}', 'destroy')
            ->middleware('role.permission:customers-delete')
            ->name('admin.customers.destroy');
        Route::get('/{customer}/documents/{attachment}/preview', 'previewDocument')
            ->name('admin.customers.documents.preview');
        Route::get('/{customer}/documents/{attachment}/download', 'downloadDocument')
            ->name('admin.customers.documents.download');
        Route::post('/{customer}/documents', 'storeDocuments')
            ->middleware('role.permission:customers-documents-upload')
            ->name('admin.customers.documents.store');
        Route::get('/{customer}/store-credit', [AdminCustomerStoreCreditController::class, 'show'])
            ->middleware('role.permission:customers')
            ->name('admin.customers.store-credit.show');
        Route::post('/{customer}/store-credit/adjust', [AdminCustomerStoreCreditController::class, 'adjust'])
            ->middleware(['role.permission:customers-store-credit-adjust', 'throttle:30,1'])
            ->name('admin.customers.store-credit.adjust');
        Route::get('/{customer}/payments', 'payments')->name('admin.customers.payments');
        Route::get('/{customer}/finance', 'finance')->name('admin.customers.finance');
        Route::get('/{customer}', 'show')->name('admin.customers.show');
    });

    Route::prefix('invoices')->controller(InvoiceController::class)->middleware('role.permission:invoices')->group(function () {
        Route::get('/', 'index');
        Route::get('/stats', 'stats');
        Route::get('/options', 'options');
        Route::get('/prefill', 'prefill')->middleware('role.permission:invoices-create');
        Route::get('/catalog-items', 'catalogItems')->middleware('role.permission:invoices-create');
        Route::post('/', 'store')->middleware('role.permission:invoices-create');
        Route::post('/bulk-actions', 'bulkAction')->middleware('role.permission:invoices-delete');
        Route::put('/{invoice}', 'update')->middleware('role.permission:invoices-edit')->whereNumber('invoice');
        Route::delete('/{invoice}', 'destroy')->middleware('role.permission:invoices-delete')->whereNumber('invoice');
        Route::post('/{invoice}/mark-sent', 'markSent')->middleware('role.permission:invoices-edit')->whereNumber('invoice');
        Route::post('/{invoice}/cancel', 'cancel')->middleware('role.permission:invoices-edit')->whereNumber('invoice');
        Route::post('/{invoice}/void', 'void')->middleware('role.permission:invoices-edit')->whereNumber('invoice');
        Route::get('/{invoice}/pdf', 'pdf')->whereNumber('invoice');
        Route::get('/{invoice}/pdf/download', 'downloadPdf')->whereNumber('invoice');
        Route::get('/{invoice}', 'show')->whereNumber('invoice');
    });

    Route::prefix('quotations')->controller(QuotationController::class)->middleware('role.permission:quotations')->group(function () {
        Route::get('/', 'index');
        Route::get('/options', 'options');
        Route::get('/prefill', 'prefill')->middleware('role.permission:quotations-create');
        Route::get('/catalog-items', 'catalogItems')->middleware('role.permission:quotations-create');
        Route::post('/', 'store')->middleware('role.permission:quotations-create');
        Route::post('/bulk-actions', 'bulkAction');
        Route::put('/{quotation}', 'update')->middleware('role.permission:quotations-edit')->whereNumber('quotation');
        Route::delete('/{quotation}', 'destroy')->middleware('role.permission:quotations-delete')->whereNumber('quotation');
        Route::post('/{quotation}/status', 'changeStatus')->middleware('role.permission:quotations-edit')->whereNumber('quotation');
        Route::post('/{quotation}/send', 'send')->middleware('role.permission:quotations-edit')->whereNumber('quotation');
        Route::post('/{quotation}/extend', 'extend')->middleware('role.permission:quotations-edit')->whereNumber('quotation');
        Route::post('/{quotation}/convert', 'convert')->middleware(['role.permission:quotations-edit', 'role.permission:invoices-create'])->whereNumber('quotation');
        Route::post('/{quotation}/revisions', 'revise')->middleware('role.permission:quotations-edit')->whereNumber('quotation');
        Route::post('/{quotation}/cancel', 'cancel')->middleware('role.permission:quotations-edit')->whereNumber('quotation');
        Route::get('/{quotation}/pdf', 'pdf')->whereNumber('quotation');
        Route::get('/{quotation}/pdf/download', 'downloadPdf')->whereNumber('quotation');
        Route::get('/{quotation}', 'show')->whereNumber('quotation');
    });

    Route::prefix('proposals')->controller(ProposalController::class)->middleware('role.permission:proposals')->group(function () {
        Route::get('/', 'index');
        Route::get('/options', 'options');
        Route::get('/prefill', 'prefill');
        Route::get('/catalog-items', 'catalogItems');
        Route::post('/', 'store')->middleware('role.permission:proposals-create');
        Route::post('/bulk-actions', 'bulkAction');
        Route::put('/{proposal}', 'update')->middleware('role.permission:proposals-edit')->whereNumber('proposal');
        Route::delete('/{proposal}', 'destroy')->middleware('role.permission:proposals-delete')->whereNumber('proposal');
        Route::post('/{proposal}/status', 'changeStatus')->middleware('role.permission:proposals-edit')->whereNumber('proposal');
        Route::post('/{proposal}/send', 'send')->middleware('role.permission:proposals-edit')->whereNumber('proposal');
        Route::post('/{proposal}/extend', 'extend')->middleware('role.permission:proposals-edit')->whereNumber('proposal');
        Route::post('/{proposal}/cancel', 'cancel')->middleware('role.permission:proposals-edit')->whereNumber('proposal');
        Route::post('/{proposal}/convert', 'convert')->middleware('role.permission:proposals-edit')->whereNumber('proposal');
        Route::post('/{proposal}/quotation', 'createQuotation')
            ->middleware(['role.permission:proposals-edit', 'role.permission:quotations-create'])
            ->whereNumber('proposal');
        Route::post('/{proposal}/convert-to-invoice', 'convertToInvoice')
            ->middleware(['role.permission:proposals-edit', 'role.permission:invoices-create'])
            ->whereNumber('proposal');
        Route::post('/{proposal}/revisions', 'revise')->middleware('role.permission:proposals-edit')->whereNumber('proposal');
        Route::get('/{proposal}/pdf', 'pdf')->whereNumber('proposal');
        Route::get('/{proposal}/pdf/download', 'downloadPdf')->whereNumber('proposal');
        Route::get('/{proposal}', 'show')->whereNumber('proposal');
    });

    Route::prefix('expenses')->controller(ExpenseController::class)->group(function () {
        Route::get('/source-context', 'sourceContext')->middleware('role.permission:expenses-create,expenses-edit');
        Route::get('/{expense}/invoice-options', 'invoiceOptions')->middleware('role.permission:expenses')->whereNumber('expense');
        Route::post('/{expense}/bill', 'bill')->middleware('role.permission:expenses')->whereNumber('expense');
        Route::get('/', 'index')->middleware('role.permission:expenses');
        Route::get('/options', 'options')->middleware('role.permission:expenses,expenses-create,expenses-edit');
        Route::get('/duplicate-check', 'duplicateCheck')->middleware('role.permission:expenses-create,expenses-edit');
        Route::post('/', 'store')->middleware('role.permission:expenses-create');
        Route::post('/bulk-actions', 'bulkAction')->middleware('role.permission:expenses-approve,expenses-cancel,expenses-delete');
        Route::put('/{expense}', 'update')->middleware('role.permission:expenses-edit')->whereNumber('expense');
        Route::delete('/{expense}', 'destroy')->middleware('role.permission:expenses-delete')->whereNumber('expense');
        Route::post('/{expense}/approve', 'approve')->middleware('role.permission:expenses-approve')->whereNumber('expense');
        Route::post('/{expense}/cancel', 'cancel')->middleware('role.permission:expenses-cancel')->whereNumber('expense');
        Route::post('/{expense}/payments', 'payment')->middleware('role.permission:expenses-pay,supplier-payments-pay')->whereNumber('expense');
        Route::get('/{expense}', 'show')->middleware('role.permission:expenses')->whereNumber('expense');
    });

    Route::prefix('expense-categories')->controller(ExpenseCategoryController::class)->middleware('role.permission:expense-categories')->group(function () {
        Route::get('/', 'index');
        Route::post('/bulk-actions', 'bulkAction');
        Route::post('/', 'store')->middleware('role.permission:expense-categories-create');
        Route::put('/{expenseCategory}', 'update')->middleware('role.permission:expense-categories-edit')->whereNumber('expenseCategory');
        Route::delete('/{expenseCategory}', 'destroy')->middleware('role.permission:expense-categories-delete')->whereNumber('expenseCategory');
    });

    Route::prefix('suppliers')->controller(SupplierController::class)->group(function () {
        Route::get('/types', 'types')->middleware('role.permission:suppliers,supplier.create,supplier.update,expenses');
        Route::post('/types', 'storeType')->middleware('role.permission:supplier.update');
        Route::put('/types/{supplierType}', 'updateType')->middleware('role.permission:supplier.update')->whereNumber('supplierType');
        Route::delete('/types/{supplierType}', 'destroyType')->middleware('role.permission:supplier.update')->whereNumber('supplierType');
        Route::get('/options', 'options')->middleware('role.permission:expenses');
        Route::get('/payables', 'payables')->middleware('role.permission:supplier-payments');
        Route::get('/', 'index')->middleware('role.permission:suppliers');
        Route::post('/', 'store')->middleware('role.permission:supplier.create');
        Route::post('/bulk-actions', 'bulkAction')->middleware('role.permission:suppliers');
        Route::get('/{supplier}', 'show')->middleware('role.permission:suppliers')->whereNumber('supplier');
        Route::put('/{supplier}', 'update')->middleware('role.permission:supplier.update')->whereNumber('supplier');
        Route::delete('/{supplier}', 'destroy')->middleware('role.permission:supplier.delete')->whereNumber('supplier');
    });

    Route::prefix('transactions')->controller(PaymentTransactionController::class)->group(function () {
        Route::get('/', 'index')->middleware('role.permission:transactions,refunds');
        Route::get('/stats', 'stats')->middleware('role.permission:transactions');
        Route::post('/', 'store')->middleware('role.permission:invoices-collect-payment');
        Route::post('/bulk-actions', 'bulkAction')->middleware('role.permission:transactions-void,transactions-delete');
        Route::post('/{paymentTransaction}/refund', 'refund')->middleware('role.permission:refunds-process')->whereNumber('paymentTransaction');
        Route::post('/{paymentTransaction}/void', 'void')->middleware('role.permission:transactions-void')->whereNumber('paymentTransaction');
        Route::delete('/{paymentTransaction}', 'destroy')->middleware('role.permission:transactions-delete')->whereNumber('paymentTransaction');
        Route::get('/{paymentTransaction}/receipt', 'receipt')->middleware('role.permission:transactions,refunds')->whereNumber('paymentTransaction');
        Route::get('/{paymentTransaction}/receipt/download', 'downloadReceipt')->middleware('role.permission:transactions,refunds')->whereNumber('paymentTransaction');
        Route::get('/{paymentTransaction}', 'show')->middleware('role.permission:transactions,refunds')->whereNumber('paymentTransaction');
    });

    Route::prefix('staff')->controller(AdminStaffController::class)->group(function () {
        Route::get('', 'index')->middleware('role.permission:user-list,team-assign-members')->name('admin.users.index');
        Route::get('/roles', 'roles')->middleware('role.permission:user-create,user-edit,user-assign-role')->name('admin.users.roles');
        Route::post('/store', 'store')->middleware(['role.permission:user-create', 'role.permission:user-assign-role'])->name('admin.users.store');
        Route::post('/{user}/password-reset', 'resetPassword')->middleware('role.permission:user-reset-password')->name('admin.users.password-reset');
        Route::put('/update/{user}', 'update')->middleware(['role.permission:user-edit', 'role.permission:user-assign-role'])->name('admin.users.update');
        Route::delete('/delete/{user}', 'destroy')->middleware('role.permission:user-delete')->name('admin.users.destroy');
        Route::get('/{user}/activity', 'activity')->name('admin.users.activity');
        Route::get('/{user}/performance', 'performance')->middleware('role.permission:user-list,staff-performance-report')->name('admin.users.performance');
        Route::get('/{user}', 'show')->name('admin.users.show');
    });

    Route::prefix('roles')->controller(RoleController::class)->group(function () {
        Route::get('/', 'index')
            ->middleware('role.permission:role-list')
            ->name('admin.roles.index');
        Route::post('/', 'store')
            ->middleware(['role.permission:role-list', 'role.permission:role-create'])
            ->name('admin.roles.store');
        Route::get('/{role}', 'show')
            ->middleware('role.permission:role-list')
            ->whereNumber('role')
            ->name('admin.roles.show');
        Route::match(['put', 'patch'], '/{role}', 'update')
            ->middleware(['role.permission:role-list', 'role.permission:role-edit'])
            ->whereNumber('role')
            ->name('admin.roles.update');
        Route::delete('/{role}', 'destroy')
            ->middleware(['role.permission:role-list', 'role.permission:role-delete'])
            ->whereNumber('role')
            ->name('admin.roles.destroy');
    });
    Route::get('/permissions', [RolePermissionController::class, 'permissions'])->middleware('role.permission:role-list')->name('admin.permissions.index');

    Route::prefix('teams')->controller(TeamController::class)->group(function () {
        Route::get('/', 'index')->middleware('role.permission:team-list')->name('admin.teams.index');
        Route::post('/', 'store')->middleware('role.permission:team-create')->name('admin.teams.store');
        Route::get('/{team}', 'show')->middleware('role.permission:team-list')->whereNumber('team')->name('admin.teams.show');
        Route::match(['put', 'patch'], '/{team}', 'update')->middleware('role.permission:team-edit')->whereNumber('team')->name('admin.teams.update');
        Route::delete('/{team}', 'destroy')->middleware('role.permission:team-delete')->whereNumber('team')->name('admin.teams.destroy');
    });

    Route::controller(PageController::class)->middleware('role.permission:page-list')->group(function () {
        Route::get('/page/list', 'index')->name('admin.pages.index');
        Route::post('/page/create', 'create')->middleware('role.permission:page-create')->name('admin.pages.create');
        Route::get('/page/edit/{page_id}', 'edit')->middleware('role.permission:page-edit')->name('admin.pages.edit');
        Route::put('/page/update/{page_id}', 'update')->middleware('role.permission:page-edit')->name('admin.pages.update');
        Route::delete('/page/delete/{page_id}', 'delete')->middleware('role.permission:page-delete')->name('admin.pages.delete');
    });

    Route::prefix('page-builder')->controller(PageBuilderController::class)->middleware('role.permission:page-list')->group(function () {
        Route::get('/{id}/edit', 'edit')->middleware('role.permission:page-edit');
        Route::put('/{id}', 'save')->middleware('role.permission:page-edit');
        Route::get('/widget-sources', 'widgetSources');
    });

    Route::prefix('builder-templates')
        ->controller(BuilderTemplateController::class)
        ->middleware('role.permission:details-templates')
        ->group(function (): void {
            Route::get('/', 'index');
            Route::get('/context/{context}', 'showByContext')
                ->where('context', '[A-Za-z0-9_-]+');
            Route::get('/{builderTemplate}/edit', 'edit')->whereNumber('builderTemplate');
            Route::put('/{builderTemplate}', 'save')->middleware('role.permission:details-templates-edit')->whereNumber('builderTemplate');
        });

    Route::controller(MenuController::class)->middleware('role.permission:menu')->group(function () {
        Route::get('/menus/options', 'options')->name('admin.menu.options');
        Route::get('/menus', 'getMenu')->name('admin.menu.index');
        Route::post('/create/menu', 'create')->middleware('role.permission:menu-create')->name('admin.menu.create');
        Route::put('/menu/edit/{menu}', 'update')->middleware('role.permission:menu-edit')->name('admin.menu.update');
        Route::post('/menu/delete/{id}', 'delete')->middleware('role.permission:menu-delete')->name('admin.menu.delete');
        Route::post('/media/upload', 'upload');
    });

    Route::controller(MenuItemController::class)->middleware('role.permission:menu')->group(function () {
        Route::get('/menu-items/{menu_id}', 'getItems');
        Route::post('/menu-item/add/{id}', 'store')->middleware('role.permission:menu-edit');
        Route::post('/menu-item/update/{id}', 'update')->middleware('role.permission:menu-edit');
        Route::put('/menu-allitems/update/{menu}', 'allItemsUpdate')->middleware('role.permission:menu-edit');
        Route::post('/menu-item/delete/{id}', 'delete')->middleware('role.permission:menu-edit');
    });

    Route::controller(MediaController::class)->group(function () {
        Route::get('/media', 'index');
        Route::post('/media', 'store');
        Route::post('/media/move', 'move');
        Route::post('/media/storage/move', 'moveToStorage');
        Route::get('/media/stats', 'stats');
        Route::get('/media/activity', 'activity');
        Route::get('/media/folders/tree', 'folderTree');
        Route::post('/media/folders', 'storeFolder');
        Route::put('/media/folders/{folder}', 'updateFolder');
        Route::delete('/media/folders/{folder}', 'destroyFolder');
        Route::post('/media/{media}/favorite', 'toggleFavorite');
        Route::post('/media/{id}/restore', 'restore');
        Route::delete('/media/{id}/force', 'forceDestroy');
        Route::put('/media/update/{media}', 'update');
        Route::delete('/media/delete/{id}', 'destroy');

        // upload file direct folder
        Route::post('/upload/videos', 'uploadVideo');
        Route::post('/upload/images', 'uploadImageFolder'); // upload image direct folder
        Route::get('/upload/images', 'getImages'); // get image direct folder
        Route::delete('/upload/files', 'destroyUploadedAsset');
    });

    Route::controller(MediaSettingsController::class)->group(function () {
        Route::get('/media/settings', 'index')->middleware('role.permission:settings');
        Route::put('/media/settings', 'update')->middleware('role.permission:settings-edit');
        Route::post('/media/settings/test', 'test')->middleware('role.permission:settings-edit');
        Route::post('/media/settings/storage-link', 'createStorageLink')
            ->middleware('role.permission:settings-edit');
        Route::post('/get/media/settings', 'getSettings');
    });

    Route::get('/inbox/appearance', [InboxAppearanceController::class, 'show'])
        ->middleware('role.permission:settings,settings-edit,contacts,conversations-inbox-list,support-tickets-list');
    Route::put('/inbox/appearance', [InboxAppearanceController::class, 'update'])
        ->middleware('role.permission:settings-edit');
    Route::prefix('inbox')
        ->middleware('role.permission:contacts,conversations-inbox-list,support-tickets-list')
        ->group(function (): void {
            Route::get('/', [InboxController::class, 'index']);
            Route::get('/sources', [InboxController::class, 'sources']);

            Route::get('/{item}', [InboxController::class, 'show'])->whereNumber('item');
            Route::get('/{item}/messages', [InboxController::class, 'messages'])->whereNumber('item');
            Route::post('/{item}/messages', [InboxMessageController::class, 'store'])
                ->middleware('throttle:60,1')
                ->whereNumber('item');
            Route::put('/{item}/messages/{message}', [InboxMessageController::class, 'update'])
                ->middleware('throttle:30,1')
                ->whereNumber(['item', 'message']);
            Route::delete('/{item}/messages/{message}', [InboxMessageController::class, 'destroy'])
                ->middleware('throttle:30,1')
                ->whereNumber(['item', 'message']);
            Route::post('/{item}/read', [InboxController::class, 'markRead'])->whereNumber('item');
            Route::patch('/{item}/status', [InboxController::class, 'updateStatus'])
                ->middleware('throttle:30,1')
                ->whereNumber('item');
            Route::put('/{item}/assignees', [InboxAssignmentController::class, 'update'])
                ->middleware('throttle:30,1')
                ->whereNumber('item');
        });

    Route::prefix('reviews')->controller(\App\Http\Controllers\Api\V1\AdminReviewController::class)->middleware('role.permission:reviews')->group(function () {
        Route::get('/', 'index');
        Route::post('/bulk-actions', 'bulkAction')->middleware('role.permission:reviews-moderate,reviews-delete');
        Route::get('/{review}', 'show')->whereNumber('review');
        Route::patch('/{review}/status', 'status')->middleware('role.permission:reviews-moderate')->whereNumber('review');
        Route::put('/{review}/reply', 'reply')->middleware('role.permission:reviews-reply')->whereNumber('review');
        Route::delete('/{review}', 'destroy')->middleware('role.permission:reviews-delete')->whereNumber('review');
    });

    Route::controller(ContactFormController::class)
        ->middleware('role.permission:contacts')
        ->group(function () {
            Route::get('/contact-form/submissions', 'index')->name('admin.contacts.index');
            Route::post('/contact-form/submissions/bulk-actions', 'bulkAction')->middleware('role.permission:contacts-status,contacts-delete')->name('admin.contacts.bulk-actions');
            Route::get('/contact-form/submissions/{id}', 'show')->name('admin.contacts.show');
            Route::put('/contact-form/submissions/{id}', 'update')->middleware('role.permission:contacts-edit,contacts-status')->name('admin.contacts.update');
            Route::delete('/contact-form/submissions/{id}', 'destroy')->middleware('role.permission:contacts-delete')->name('admin.contacts.destroy');
        });

    Route::prefix('/maintenance')->group(function () {
        Route::post('/{action}', function (Request $request, $action) {
            $output = [];

            if ($action === 'clear-cache' || $action === 'all') {
                Artisan::call('cache:clear');
                $output[] = trim(Artisan::output());
                Artisan::call('config:clear');
                $output[] = trim(Artisan::output());
                Artisan::call('route:clear');
                $output[] = trim(Artisan::output());
                Artisan::call('view:clear');
                $output[] = trim(Artisan::output());
                Artisan::call('queue:restart');
                $output[] = trim(Artisan::output());
            }

            if ($action === 'optimize' || $action === 'all') {
                Artisan::call('config:cache');
                $output[] = trim(Artisan::output());
                Artisan::call('route:cache');
                $output[] = trim(Artisan::output());
                Artisan::call('view:cache');
                $output[] = trim(Artisan::output());
            }

            $output = array_filter($output, function ($line) {
                return ! empty(trim($line));
            });

            Cache::put("maintenance_last_run_{$action}", now(), 3600);

            return response()->json([
                'status' => 'success',
                'output' => array_values($output),
                'last_run' => Cache::get("maintenance_last_run_{$action}"),
            ]);
        });

        Route::get('/last-run', function () {
            $actions = ['clear-cache', 'optimize', 'all'];
            $lastRuns = [];

            foreach ($actions as $action) {
                $lastRuns[$action] = Cache::get("maintenance_last_run_{$action}");
            }

            return response()->json($lastRuns);
        });

        Route::get('/storage-link', function (PublicStorageLinkService $storageLinkService) {
            $message = $storageLinkService->createOrRebuild();

            return back()->with('message', $message);
        });
    });

    Route::prefix('/seo')->group(function () {
        Route::get('/', [SeoController::class, 'index']);
        Route::get('/languages', [SeoController::class, 'getLanguages']);
        Route::get('/pages', [SeoController::class, 'getPages']);
        Route::get('/{page}', [SeoController::class, 'show']);
        Route::post('/', [SeoController::class, 'store']);
        Route::put('/{page}', [SeoController::class, 'update']);
        Route::delete('/{page}', [SeoController::class, 'destroy']);
    });

    Route::controller(TranslationController::class)->group(function () {
        Route::get('translation-map/{locale?}', 'translationMap');
        Route::post('translation/resolve', 'resolve');
        Route::get('translation/provider-settings', 'providerSettings')->middleware('role.permission:translation-settings');
        Route::put('translation/provider-settings', 'updateProviderSettings')->middleware('role.permission:translation-settings');
        Route::post('translation/provider-test', 'testProvider')->middleware('role.permission:translation-settings');
        Route::get('translations/export/{locale?}', 'exportAll')->middleware('role.permission:translation-export');
        Route::post('translations/import/{locale?}', 'import')->middleware('role.permission:translation-import');
        Route::post('translations/{locale}/auto-translate', 'autoTranslateLanguage')->middleware('role.permission:translation-auto-translate');
        Route::get('translations/auto-translate/status/{jobId}', 'autoTranslateLanguageStatus')->middleware('role.permission:translation-auto-translate');
        Route::post('translations/auto-translate/status/{jobId}/cancel', 'cancelAutoTranslateLanguage')->middleware('role.permission:translation-auto-translate');
        Route::post('translations/{locale}/auto-translate-key', 'autoTranslateKey')->middleware('role.permission:translation-auto-translate');
        Route::get('translations/{locale?}', 'show')->middleware('role.permission:translation');
        Route::post('translation', 'store')->middleware('role.permission:translation-edit');
        Route::put('translation/{id}', 'update')->middleware('role.permission:translation-edit');
        Route::delete('translation/{id}', 'destroy')->middleware('role.permission:translation-delete');
        Route::post('/auto-translate', 'autoTranslate')->middleware('role.permission:translation-auto-translate');
    });

    Route::prefix('languages')->middleware('role.permission:languages')->group(function () {
        Route::get('/', [LanguageController::class, 'index'])->name('admin.languages.index');
        Route::get('/{id}', [LanguageController::class, 'show'])->name('admin.languages.show');
        Route::post('/', [LanguageController::class, 'store'])->middleware('role.permission:languages-create')->name('admin.languages.store');
        Route::put('/{id}', [LanguageController::class, 'update'])->middleware('role.permission:languages-edit')->name('admin.languages.update');
        Route::delete('/{id}', [LanguageController::class, 'destroy'])->middleware('role.permission:languages-delete')->name('admin.languages.destroy');
        Route::put('/{id}/rtl', [LanguageController::class, 'updateRtl'])->middleware('role.permission:languages-edit')->name('admin.languages.rtl');
        Route::put('/{id}/default', [LanguageController::class, 'updateDefault'])->middleware('role.permission:languages-status')->name('admin.languages.default');
    });

    Route::prefix('notifications')->group(function () {
        Route::get('/', [NotificationController::class, 'index']);
        Route::get('/unread-count', [NotificationController::class, 'unreadCount']);
        Route::get('/realtime-config', [NotificationController::class, 'realtimeConfig']);
        Route::post('/mark-all-seen', [NotificationController::class, 'markAllSeen']);
        Route::post('/mark-all-read', [NotificationController::class, 'markAllRead']);
        Route::post('/{id}/seen', [NotificationController::class, 'markSeen']);
        Route::post('/{id}/read', [NotificationController::class, 'markRead']);
    });

    Route::prefix('attributes')->group(function () {
        Route::get('/', [AttributeController::class, 'index']);
        Route::post('/', [AttributeController::class, 'store']);
        Route::get('/{attribute}', [AttributeController::class, 'show']);
        Route::put('/{attribute}', [AttributeController::class, 'update']);
        Route::delete('/{attribute}', [AttributeController::class, 'destroy']);
        Route::post('/{attribute}/options', [AttributeController::class, 'storeOption']);
        Route::put('/{attribute}/options/{option}', [AttributeController::class, 'updateOption']);
        Route::delete('/{attribute}/options/{option}', [AttributeController::class, 'destroyOption']);
    });

    Route::prefix('locations')->group(function () {
        Route::get('/', [LocationController::class, 'index']);
        Route::get('/options', [LocationController::class, 'options']);
        Route::get('/country-options', [LocationController::class, 'countryOptions']);
        Route::get('/select-options', [LocationController::class, 'locationSelectOptions']);
        Route::get('/places', [LocationController::class, 'placeSearch'])->middleware('throttle:30,1');
        Route::post('/places', [LocationController::class, 'storePlace']);
        Route::post('/', [LocationController::class, 'store']);
        Route::get('/{location}', [LocationController::class, 'show']);
        Route::put('/{location}', [LocationController::class, 'update']);
        Route::delete('/{location}', [LocationController::class, 'destroy']);
    });

    Route::prefix('testimonials')->group(function () {
        Route::get('/', [TestimonialController::class, 'index']);
        Route::post('/', [TestimonialController::class, 'store']);
        Route::post('/reorder', [TestimonialController::class, 'reorder']);
        Route::get('/{testimonial}', [TestimonialController::class, 'show']);
        Route::put('/{testimonial}', [TestimonialController::class, 'update']);
        Route::delete('/{testimonial}', [TestimonialController::class, 'destroy']);
        Route::post('/{testimonial}/status', [TestimonialController::class, 'updateStatus']);
        Route::post('/{testimonial}/featured', [TestimonialController::class, 'updateFeatured']);
    });

    Route::prefix('faqs')->group(function () {
        Route::get('/', [FaqController::class, 'index']);
        Route::post('/', [FaqController::class, 'store']);
        Route::get('/{faq}', [FaqController::class, 'show']);
        Route::put('/{faq}', [FaqController::class, 'update']);
        Route::delete('/{faq}', [FaqController::class, 'destroy']);
        Route::post('/{faq}/status', [FaqController::class, 'updateStatus']);
    });

    Route::prefix('blog')->group(function () {
        Route::get('/stats', [BlogPostController::class, 'stats'])->middleware('role.permission:all-blogs');
        Route::get('/options', [BlogPostController::class, 'options'])->middleware('role.permission:all-blogs,add-new-blog,blog-categories');
        Route::get('/authors', [BlogPostController::class, 'authors'])->middleware('role.permission:blog-authors');
        Route::get('/posts', [BlogPostController::class, 'index'])->middleware('role.permission:all-blogs');
        Route::post('/posts', [BlogPostController::class, 'store'])->middleware('role.permission:add-new-blog');
        Route::post('/posts/bulk-actions', [BlogPostController::class, 'bulkAction'])->middleware('role.permission:blog-posts-edit,blog-posts-delete');
        Route::post('/posts/{id}/restore', [BlogPostController::class, 'restore'])->whereNumber('id')->middleware('role.permission:blog-posts-delete');
        Route::delete('/posts/{id}/force', [BlogPostController::class, 'forceDestroy'])->whereNumber('id')->middleware('role.permission:blog-posts-delete');
        Route::get('/posts/{blogPost}', [BlogPostController::class, 'show'])->middleware('role.permission:all-blogs,blog-posts-edit,add-new-blog');
        Route::put('/posts/{blogPost}', [BlogPostController::class, 'update'])->middleware('role.permission:blog-posts-edit,add-new-blog');
        Route::delete('/posts/{blogPost}', [BlogPostController::class, 'destroy'])->middleware('role.permission:blog-posts-delete');

        Route::get('/categories', [BlogCategoryController::class, 'index'])->middleware('role.permission:blog-categories');
        Route::post('/categories', [BlogCategoryController::class, 'store'])->middleware('role.permission:blog-categories-manage');
        Route::put('/categories/{blogCategory}', [BlogCategoryController::class, 'update'])->middleware('role.permission:blog-categories-manage');
        Route::delete('/categories/{blogCategory}', [BlogCategoryController::class, 'destroy'])->middleware('role.permission:blog-categories-manage');

        Route::get('/comments', [BlogCommentController::class, 'index'])->middleware('role.permission:blog-comments');
        Route::get('/comments/stats', [BlogCommentController::class, 'stats'])->middleware('role.permission:blog-comments');
        Route::post('/comments/bulk-actions', [BlogCommentController::class, 'bulkAction'])->middleware('role.permission:blog-comments-moderate,blog-comments-delete');
        Route::post('/comments/{blogComment}/moderate', [BlogCommentController::class, 'moderate'])->middleware('role.permission:blog-comments-moderate');
        Route::delete('/comments/{blogComment}', [BlogCommentController::class, 'destroy'])->middleware('role.permission:blog-comments-delete');

        Route::get('/settings', [BlogSettingsController::class, 'show'])->middleware('role.permission:blog-settings');
        Route::put('/settings', [BlogSettingsController::class, 'update'])->middleware('role.permission:blog-settings-edit');
    });

    Route::prefix('categories')->group(function () {
        Route::get('/', [CategoryController::class, 'index']);
        Route::get('/options', [CategoryController::class, 'options']);
        Route::post('/', [CategoryController::class, 'store']);
        Route::get('/{category}', [CategoryController::class, 'show']);
        Route::put('/{category}', [CategoryController::class, 'update']);
        Route::delete('/{category}', [CategoryController::class, 'destroy']);
    });

    Route::prefix('helper')->group(function () {
        Route::post('/status/change', [HelperController::class, 'statusChange']);
    });
});

Route::post('/contact-form/submit', [ContactFormController::class, 'submit'])
    ->middleware('throttle:contact-form');
