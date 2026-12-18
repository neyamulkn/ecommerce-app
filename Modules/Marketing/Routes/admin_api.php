<?php

use Illuminate\Support\Facades\Route;
use Modules\Marketing\Http\Controllers\Admin\MarketingAudienceController;
use Modules\Marketing\Http\Controllers\Admin\MarketingCampaignController;
use Modules\Marketing\Http\Controllers\Admin\MarketingReportController;
use Modules\Marketing\Http\Controllers\Admin\MarketingSettingController;
use Modules\Marketing\Http\Controllers\Admin\NewsletterSubscriberController;

Route::prefix('marketing')->group(function (): void {
    Route::post('/subscribers/bulk-unsubscribe', [NewsletterSubscriberController::class, 'bulk'])->middleware('role.permission:marketing-subscribers-edit')->defaults('bulk_action', 'unsubscribe');
    Route::post('/subscribers/bulk-delete', [NewsletterSubscriberController::class, 'bulk'])->middleware('role.permission:marketing-subscribers-delete')->defaults('bulk_action', 'delete');
    Route::put('/subscribers/{subscriber}', [NewsletterSubscriberController::class, 'update'])->middleware('role.permission:marketing-subscribers-edit');
    Route::delete('/subscribers/{subscriber}', [NewsletterSubscriberController::class, 'destroy'])->middleware('role.permission:marketing-subscribers-delete');
    Route::get('/subscribers', [NewsletterSubscriberController::class, 'index'])->middleware('role.permission:marketing-subscribers');
    Route::get('/subscribers/export', [NewsletterSubscriberController::class, 'export'])->middleware('role.permission:marketing-subscribers-export');
    Route::post('/subscribers', [NewsletterSubscriberController::class, 'store'])->middleware('role.permission:marketing-subscribers-create');
    Route::post('/subscribers/{subscriber}/unsubscribe', [NewsletterSubscriberController::class, 'unsubscribe'])->middleware('role.permission:marketing-subscribers-edit');
    Route::get('/campaigns', [MarketingCampaignController::class, 'index'])->middleware('role.permission:marketing-campaigns');
    Route::get('/campaigns-summary', [MarketingCampaignController::class, 'summary'])->middleware('role.permission:marketing-campaigns');
    Route::get('/campaigns-meta', [MarketingCampaignController::class, 'meta'])->middleware('role.permission:marketing-campaigns');
    Route::post('/campaigns', [MarketingCampaignController::class, 'store'])->middleware('role.permission:marketing-campaigns-create');
    Route::get('/campaigns/{campaign}', [MarketingCampaignController::class, 'show'])->middleware('role.permission:marketing-campaigns');
    Route::put('/campaigns/{campaign}', [MarketingCampaignController::class, 'update'])->middleware('role.permission:marketing-campaigns-edit');
    Route::delete('/campaigns/{campaign}', [MarketingCampaignController::class, 'destroy'])->middleware('role.permission:marketing-campaigns-delete');
    Route::post('/campaigns/{campaign}/launch', [MarketingCampaignController::class, 'launch'])->middleware('role.permission:marketing-campaigns-launch');
    Route::post('/campaigns/{campaign}/pause', [MarketingCampaignController::class, 'pause'])->middleware('role.permission:marketing-campaigns-launch');
    Route::post('/campaigns/{campaign}/duplicate', [MarketingCampaignController::class, 'duplicate'])->middleware('role.permission:marketing-campaigns-create');

    Route::get('/audiences', [MarketingAudienceController::class, 'index'])->middleware('role.permission:marketing-audiences');
    Route::get('/audiences-meta', [MarketingAudienceController::class, 'meta'])->middleware('role.permission:marketing-audiences');
    Route::post('/audiences/preview', [MarketingAudienceController::class, 'preview'])->middleware('role.permission:marketing-audiences');
    Route::post('/audiences', [MarketingAudienceController::class, 'store'])->middleware('role.permission:marketing-audiences-create');
    Route::put('/audiences/{audience}', [MarketingAudienceController::class, 'update'])->middleware('role.permission:marketing-audiences-edit');
    Route::delete('/audiences/{audience}', [MarketingAudienceController::class, 'destroy'])->middleware('role.permission:marketing-audiences-delete');

    Route::get('/reports', MarketingReportController::class)->middleware('role.permission:marketing-reports');
    Route::get('/settings', [MarketingSettingController::class, 'show'])->middleware('role.permission:marketing-settings');
    Route::put('/settings', [MarketingSettingController::class, 'update'])->middleware('role.permission:marketing-settings-edit');
});
