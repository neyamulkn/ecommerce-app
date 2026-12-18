<?php

use Illuminate\Support\Facades\Route;
use Modules\SupportTickets\Http\Controllers\Admin\OrderConversationController;
use Modules\SupportTickets\Http\Controllers\Admin\SupportTicketActivityController;
use Modules\SupportTickets\Http\Controllers\Admin\SupportTicketCategoryController;
use Modules\SupportTickets\Http\Controllers\Admin\SupportTicketController;
use Modules\SupportTickets\Http\Controllers\Admin\SupportTicketDashboardController;
use Modules\SupportTickets\Http\Controllers\Admin\SupportTicketReplyController;
use Modules\SupportTickets\Http\Controllers\Admin\SupportTicketReportController;
use Modules\SupportTickets\Http\Controllers\Admin\SupportTicketSettingController;

/*
|--------------------------------------------------------------------------
| Support Tickets — Admin API Routes
|--------------------------------------------------------------------------
*/

Route::prefix('support-tickets')->group(function (): void {
    Route::middleware('role.permission:support-tickets-list')->group(function (): void {
        // Dashboard
        Route::get('/dashboard', SupportTicketDashboardController::class);

        // Tickets CRUD
        Route::get('/', [SupportTicketController::class, 'index']);
        Route::get('/form-options', [SupportTicketController::class, 'formOptions']);
        Route::post('/', [SupportTicketController::class, 'store'])
            ->middleware('role.permission:support-tickets-create');
        Route::post('/bulk-actions', [SupportTicketController::class, 'bulkAction'])
            ->middleware('role.permission:support-tickets-status,support-tickets-delete');
        Route::match(['put', 'post'], '/{ticket}', [SupportTicketController::class, 'update'])
            ->whereNumber('ticket')
            ->middleware('role.permission:support-tickets-edit');
        Route::delete('/{ticket}', [SupportTicketController::class, 'destroy'])
            ->whereNumber('ticket')
            ->middleware('role.permission:support-tickets-delete');

        // Ticket management actions
        Route::post('/{ticket}/status', [SupportTicketController::class, 'updateStatus'])
            ->whereNumber('ticket')
            ->middleware('role.permission:support-tickets-status');
        Route::post('/{ticket}/assign', [SupportTicketController::class, 'assign'])
            ->whereNumber('ticket')
            ->middleware('role.permission:support-tickets-assign');
        Route::post('/{ticket}/attachments', [SupportTicketController::class, 'attachMedia'])
            ->whereNumber('ticket')
            ->middleware('role.permission:support-tickets-edit');
        Route::delete('/{ticket}/attachments/{attachment}', [SupportTicketController::class, 'removeAttachment'])
            ->whereNumber(['ticket', 'attachment'])
            ->middleware('role.permission:support-tickets-edit');
    });

    Route::get('/reports', SupportTicketReportController::class)
        ->middleware('role.permission:support-tickets-reports');

    // Ticket-scoped access is authorized by SupportTicketPolicy. This allows
    // creators and assignees to work without granting access to the full queue.
    Route::get('/{ticket}', [SupportTicketController::class, 'show'])
        ->whereNumber('ticket');
    Route::get('/{ticket}/attachments/{attachment}/download', [SupportTicketController::class, 'downloadAttachment'])
        ->whereNumber(['ticket', 'attachment']);
    Route::get('/{ticket}/replies', [SupportTicketReplyController::class, 'index'])
        ->whereNumber('ticket');
    Route::get('/{ticket}/activity', SupportTicketActivityController::class)
        ->whereNumber('ticket');
    Route::post('/{ticket}/replies', [SupportTicketReplyController::class, 'store'])
        ->whereNumber('ticket');
    Route::match(['put', 'post'], '/{ticket}/replies/{reply}', [SupportTicketReplyController::class, 'update'])
        ->whereNumber(['ticket', 'reply']);
    Route::delete('/{ticket}/replies/{reply}', [SupportTicketReplyController::class, 'destroy'])
        ->whereNumber(['ticket', 'reply']);
});

// Categories
Route::prefix('support-ticket-categories')
    ->middleware('role.permission:support-ticket-categories')
    ->group(function (): void {
        Route::get('/', [SupportTicketCategoryController::class, 'index']);
        Route::post('/', [SupportTicketCategoryController::class, 'store'])
            ->middleware('role.permission:support-ticket-categories-create');
        Route::match(['put', 'post'], '/{category}', [SupportTicketCategoryController::class, 'update'])
            ->middleware('role.permission:support-ticket-categories-edit');
        Route::delete('/{category}', [SupportTicketCategoryController::class, 'destroy'])
            ->middleware('role.permission:support-ticket-categories-delete');
        Route::post('/{category}/status/{status}', [SupportTicketCategoryController::class, 'updateStatus'])
            ->whereIn('status', ['active', 'inactive'])
            ->middleware('role.permission:support-ticket-categories-edit');
    });

// Settings
Route::prefix('support-tickets/settings')
    ->middleware('role.permission:support-tickets-settings')
    ->group(function (): void {
        Route::get('/', [SupportTicketSettingController::class, 'show']);
        Route::post('/', [SupportTicketSettingController::class, 'update'])
            ->middleware('role.permission:support-tickets-settings-edit');
    });

// The conversation about an order, on the order's own page: for ticket staff and for order staff.
Route::get('order-conversations/waiting', [OrderConversationController::class, 'waiting'])
    ->middleware('role.permission:support-tickets-list,ecommerce-orders');
Route::prefix('order-conversations/{order}')
    ->whereNumber('order')
    ->middleware('role.permission:support-tickets-list,ecommerce-orders')
    ->group(function (): void {
        Route::get('/', [OrderConversationController::class, 'show']);
        Route::post('/', [OrderConversationController::class, 'store'])->middleware('throttle:30,1,order-conversation-staff');
        Route::get('/attachments/{attachment}', [OrderConversationController::class, 'download'])->whereNumber('attachment');
    });
