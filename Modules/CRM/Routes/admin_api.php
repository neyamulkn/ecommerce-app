<?php

use Illuminate\Support\Facades\Route;
use Modules\CRM\Http\Controllers\Admin\ContactSubmissionLeadController;
use Modules\CRM\Http\Controllers\Admin\CrmCalendarController;
use Modules\CRM\Http\Controllers\Admin\CRMDashboardController;
use Modules\CRM\Http\Controllers\Admin\CrmLeadImportExportController;
use Modules\CRM\Http\Controllers\Admin\CrmMetaController;
use Modules\CRM\Http\Controllers\Admin\CrmRecordController;
use Modules\CRM\Http\Controllers\Admin\CrmReportController;
use Modules\CRM\Http\Controllers\Admin\CRMSettingController;
use Modules\CRM\Http\Controllers\Admin\CrmTodayWorkController;

Route::get('crm/overview', CRMDashboardController::class)
    ->middleware('role.permission:crm-dashboard');
Route::get('crm/today-work', CrmTodayWorkController::class)
    ->middleware('role.permission:crm-leads,crm-follow-ups');
Route::get('crm/meta', CrmMetaController::class)
    ->middleware('role.permission:crm-dashboard,crm-leads,crm-follow-ups,crm-notes,crm-documents,crm-customers,crm-calendar,crm-settings');
Route::get('crm/related-records/{related_entity}', [CrmMetaController::class, 'relatedRecords'])
    ->middleware('role.permission:crm-leads,crm-follow-ups,crm-notes,crm-documents,crm-customers');

Route::get('crm/reports', CrmReportController::class)
    ->middleware('role.permission:crm-reports');
Route::get('crm/reports/staff-performance', [CrmReportController::class, 'staffPerformance'])
    ->middleware('role.permission:crm-reports');
Route::get('crm/reports/staff-performance/{staff}', [CrmReportController::class, 'staffPerformanceDetails'])
    ->middleware('role.permission:crm-reports');

Route::get('crm/calendar', CrmCalendarController::class)
    ->middleware('role.permission:crm-calendar');

Route::get('crm/customers/{customer}/profile', [CrmRecordController::class, 'customerProfile'])
    ->middleware('role.permission:crm-customers');
Route::get('crm/customers/{customer}/duplicates', [CrmRecordController::class, 'customerDuplicates'])
    ->middleware('role.permission:crm-customers');
Route::get('crm/leads/{lead}/profile', [CrmRecordController::class, 'leadProfile'])
    ->middleware('role.permission:crm-leads');
Route::get('crm/leads/{lead}/duplicates', [CrmRecordController::class, 'leadDuplicates'])
    ->middleware('role.permission:crm-leads');
Route::get('crm/leads/{lead}/documents/download', [CrmRecordController::class, 'downloadLeadDocuments'])
    ->middleware('role.permission:crm-documents');
Route::post('crm/leads/check-duplicates', [CrmRecordController::class, 'checkLeadDuplicates'])
    ->middleware('role.permission:crm-leads');
Route::post('crm/leads/reorder', [CrmRecordController::class, 'reorderLeads'])
    ->middleware('role.permission:crm-leads-edit');
Route::post('crm/pipeline-stages/reorder', [CRMSettingController::class, 'reorderPipelineStages'])
    ->middleware('role.permission:crm-settings-edit');
Route::post('crm/leads/bulk-actions', [CrmRecordController::class, 'bulkLeadAction'])
    ->middleware('role.permission:crm-leads-edit,crm-leads-delete,crm-follow-ups-create');
Route::post('crm/follow-ups/bulk-actions', [CrmRecordController::class, 'bulkFollowUpAction'])
    ->middleware('role.permission:crm-follow-ups-edit,crm-follow-ups-delete');
Route::post('crm/leads/{lead}/convert', [CrmRecordController::class, 'convertLead'])
    ->middleware('role.permission:crm-leads-convert');

Route::prefix('crm/leads')->controller(CrmLeadImportExportController::class)->group(function (): void {
    Route::get('/import-export/meta', 'meta')->middleware('role.permission:crm-leads-import,crm-leads-export');
    Route::get('/import-template', 'template')->middleware('role.permission:crm-leads-import');
    Route::post('/import', 'import')->middleware(['role.permission:crm-leads-import', 'throttle:10,1']);
    Route::post('/export', 'export')->middleware(['role.permission:crm-leads-export', 'throttle:20,1']);
    Route::get('/import-export/operations/active-import', 'activeImport')->middleware('role.permission:crm-leads-import');
    Route::get('/import-export/operations/{operation}', 'show')->middleware('role.permission:crm-leads-import,crm-leads-export');
    Route::post('/import-export/operations/{operation}/confirm', 'confirm')->middleware(['role.permission:crm-leads-import', 'throttle:20,1']);
    Route::post('/import-export/operations/{operation}/process', 'processBatch')->middleware(['role.permission:crm-leads-import', 'throttle:120,1']);
    Route::post('/import-export/operations/{operation}/continue-in-browser', 'continueInBrowser')->middleware(['role.permission:crm-leads-import', 'throttle:20,1']);
    Route::post('/import-export/operations/{operation}/continue-export', 'continueExport')->middleware(['role.permission:crm-leads-export', 'throttle:10,1']);
    Route::get('/import-export/operations/{operation}/download', 'download')->middleware(['role.permission:crm-leads-export', 'throttle:30,1']);
    Route::get('/import-export/operations/{operation}/reports/{report}', 'report')->middleware(['role.permission:crm-leads-import', 'throttle:30,1']);
});

Route::get('crm/contact-submissions/{submission}/lead', [ContactSubmissionLeadController::class, 'status'])
    ->middleware('role.permission:crm-leads');
Route::post('crm/contact-submissions/{submission}/convert', [ContactSubmissionLeadController::class, 'convert'])
    ->middleware('role.permission:crm-leads-create');

Route::prefix('crm/{entity}')
    ->whereIn('entity', ['customers', 'leads', 'follow-ups', 'notes', 'documents', 'setting-options', 'pipeline-stages'])
    ->group(function (): void {
        Route::get('/', [CrmRecordController::class, 'index']);
        Route::post('/', [CrmRecordController::class, 'store']);
        Route::get('/{record}', [CrmRecordController::class, 'show']);
        Route::match(['put', 'post'], '/{record}', [CrmRecordController::class, 'update']);
        Route::delete('/{record}', [CrmRecordController::class, 'destroy']);
    });

Route::prefix('crm/settings')
    ->group(function (): void {
        Route::get('/', [CRMSettingController::class, 'show'])
            ->middleware('role.permission:crm-settings');
        Route::put('/', [CRMSettingController::class, 'update'])
            ->middleware('role.permission:crm-settings-edit');
    });
