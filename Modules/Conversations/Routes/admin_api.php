<?php

use Illuminate\Support\Facades\Route;
use Modules\Conversations\Http\Controllers\Admin\ChannelAccountController;
use Modules\Conversations\Http\Controllers\Admin\ChannelProfileController;
use Modules\Conversations\Http\Controllers\Admin\ContactController;
use Modules\Conversations\Http\Controllers\Admin\ConversationController;
use Modules\Conversations\Http\Controllers\Admin\DashboardController;
use Modules\Conversations\Http\Controllers\Admin\LabelController;
use Modules\Conversations\Http\Controllers\Admin\MessageController;
use Modules\Conversations\Http\Controllers\Admin\MetaConnectController;
use Modules\Conversations\Http\Controllers\Admin\MetaController;
use Modules\Conversations\Http\Controllers\Admin\SampleConversationController;
use Modules\Conversations\Http\Controllers\Admin\SettingController;
use Modules\Conversations\Http\Controllers\Admin\TeamController;
use Modules\Conversations\Http\Controllers\Admin\TemplateController;
use Modules\Conversations\Http\Controllers\Admin\AutomationController;
use Modules\Conversations\Http\Controllers\Admin\ReadinessController;
use Modules\Conversations\Http\Controllers\Admin\ReportController;

Route::prefix('conversations')->group(function (): void {

    Route::middleware('role.permission:conversations-dashboard')->group(function (): void {
        Route::get('/overview', DashboardController::class);
    });

    Route::middleware('role.permission:conversations-channels')->group(function (): void {
        Route::get('accounts', [ChannelAccountController::class, 'index']);
        Route::get('accounts/meta-connect/config', [MetaConnectController::class, 'config']);
        Route::post('accounts/meta-connect/discover', [MetaConnectController::class, 'discover'])->middleware(['role.permission:conversations-channels-create', 'throttle:10,1']);
        Route::post('accounts/meta-connect', [MetaConnectController::class, 'connect'])->middleware(['role.permission:conversations-channels-create', 'throttle:10,1']);
        Route::post('accounts', [ChannelAccountController::class, 'store'])->middleware('role.permission:conversations-channels-create');
        Route::put('accounts/{account}', [ChannelAccountController::class, 'update'])->middleware('role.permission:conversations-channels-edit');
        Route::delete('accounts/{account}', [ChannelAccountController::class, 'destroy'])->middleware('role.permission:conversations-channels-delete');
        Route::post('accounts/{account}/test-connection', [ChannelAccountController::class, 'testConnection'])->middleware('role.permission:conversations-channels-edit');
        Route::post('accounts/{account}/verify-webhook', [ChannelAccountController::class, 'verifyWebhook'])->middleware('role.permission:conversations-channels-edit');
        Route::get('accounts/{account}/access-token', [ChannelAccountController::class, 'accessToken'])->middleware('role.permission:conversations-channels-edit');
        Route::post('accounts/{account}/sync-templates', [TemplateController::class, 'sync'])->middleware('role.permission:conversations-channels-edit');

        Route::get('accounts/{account}/profile', [ChannelProfileController::class, 'show']);
        Route::put('accounts/{account}/profile', [ChannelProfileController::class, 'update'])->middleware('role.permission:conversations-channels-edit');

        Route::get('teams', [TeamController::class, 'index']);
        Route::post('teams', [TeamController::class, 'store']);
        Route::put('teams/{team}', [TeamController::class, 'update']);
        Route::delete('teams/{team}', [TeamController::class, 'destroy']);

        Route::get('readiness', ReadinessController::class);
    });

    Route::middleware('role.permission:conversations-contacts')->group(function (): void {
        Route::get('contacts', [ContactController::class, 'index']);
        Route::get('contacts-export', [ContactController::class, 'export']);
        Route::get('customers/search', [ContactController::class, 'searchCustomers']);
        Route::get('contacts/{contact}', [ContactController::class, 'show']);
        Route::get('contacts/{contact}/history', [ContactController::class, 'history']);
        Route::put('contacts/{contact}', [ContactController::class, 'update'])->middleware('role.permission:conversations-contacts-edit');
        Route::post('contacts/{contact}/block', [ContactController::class, 'block'])->middleware('role.permission:conversations-contacts-edit');
        Route::post('contacts/{contact}/unblock', [ContactController::class, 'unblock'])->middleware('role.permission:conversations-contacts-edit');
        Route::post('contacts/{contact}/convert-to-lead', [ContactController::class, 'convertToLead'])->middleware('role.permission:conversations-contacts-edit');
        Route::post('contacts/{contact}/link-lead', [ContactController::class, 'linkLead'])->middleware('role.permission:conversations-contacts-edit');
        Route::post('contacts/{contact}/unlink-lead', [ContactController::class, 'unlinkLead'])->middleware('role.permission:conversations-contacts-edit');
        Route::put('contacts/{contact}/customer', [ContactController::class, 'linkCustomer'])->middleware('role.permission:conversations-contacts-edit');
    });

    Route::middleware('role.permission:conversations-inbox-list')->group(function (): void {
        Route::get('conversations', [ConversationController::class, 'index']);
        Route::post('conversations/bulk-action', [ConversationController::class, 'bulkAction']);
        Route::get('labels', [LabelController::class, 'index']);
        Route::post('labels', [LabelController::class, 'store']);
        Route::put('labels/{label}', [LabelController::class, 'update']);
        Route::delete('labels/{label}', [LabelController::class, 'destroy']);
        Route::get('conversations/{conversation}', [ConversationController::class, 'show']);
        Route::post('conversations/{conversation}/assign', [ConversationController::class, 'assign'])->middleware('role.permission:conversations-inbox-assign');
        Route::post('conversations/{conversation}/claim', [ConversationController::class, 'claim'])->middleware('role.permission:conversations-inbox-assign');
        Route::post('conversations/{conversation}/status', [ConversationController::class, 'updateStatus'])->middleware('role.permission:conversations-inbox-status');
        Route::post('conversations/{conversation}/read', [ConversationController::class, 'markRead']);
        Route::put('conversations/{conversation}/labels', [ConversationController::class, 'updateLabels']);
        Route::put('conversations/{conversation}/priority', [ConversationController::class, 'updatePriority'])->middleware('role.permission:conversations-inbox-status');
        Route::post('conversations/{conversation}/notes', [ConversationController::class, 'storeNote'])->middleware('role.permission:conversations-inbox-reply');
        Route::post('conversations/{conversation}/messages', [MessageController::class, 'store'])->middleware('role.permission:conversations-inbox-reply');
        Route::post('messages/{message}/retry', [MessageController::class, 'retry'])->middleware('role.permission:conversations-inbox-reply');
        Route::post('conversations/{conversation}/template-messages', [MessageController::class, 'sendTemplate'])->middleware('role.permission:conversations-inbox-reply');
    });

    Route::middleware('role.permission:conversations-templates')->group(function (): void {
        Route::get('templates', [TemplateController::class, 'index']);
        Route::post('templates', [TemplateController::class, 'store'])->middleware('role.permission:conversations-templates-create');
        Route::post('templates/meta', [TemplateController::class, 'storeMeta'])->middleware('role.permission:conversations-templates-create');
        Route::put('templates/{template}', [TemplateController::class, 'update'])->middleware('role.permission:conversations-templates-edit');
        Route::delete('templates/{template}', [TemplateController::class, 'destroy'])->middleware('role.permission:conversations-templates-delete');
    });

    Route::middleware('role.permission:conversations-automations')->group(function (): void {
        Route::get('automations', [AutomationController::class, 'index']);
        Route::post('automations', [AutomationController::class, 'store']);
        Route::put('automations/{automation}', [AutomationController::class, 'update']);
        Route::post('automations/{automation}/toggle', [AutomationController::class, 'toggle']);
        Route::delete('automations/{automation}', [AutomationController::class, 'destroy']);
    });

    Route::middleware('role.permission:conversations-reports')->group(function (): void {
        Route::get('reports', [ReportController::class, 'index']);
        Route::get('reports/export', [ReportController::class, 'export']);
    });

    Route::get('meta', MetaController::class)->middleware('role.permission:conversations-inbox-list,conversations-contacts,conversations-channels,conversations-automations,conversations-reports,conversations-settings');
    Route::get('crm/leads', [ContactController::class, 'searchLeads'])->middleware('role.permission:conversations-inbox-list,conversations-contacts');

    Route::prefix('settings')->middleware('role.permission:conversations-settings')->group(function (): void {
        Route::get('/', [SettingController::class, 'show']);
        Route::put('/', [SettingController::class, 'update'])->middleware('role.permission:conversations-settings-edit');
        Route::get('sample-conversations', [SampleConversationController::class, 'show']);
        Route::post('sample-conversations', [SampleConversationController::class, 'store'])->middleware(['role.permission:conversations-settings-edit', 'throttle:5,1']);
        Route::delete('sample-conversations', [SampleConversationController::class, 'destroy'])->middleware('role.permission:conversations-settings-edit');
    });
});
