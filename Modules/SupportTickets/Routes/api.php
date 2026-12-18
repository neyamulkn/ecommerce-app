<?php

use App\Http\Middleware\EnsureUserType;
use Illuminate\Support\Facades\Route;
use Modules\SupportTickets\Http\Controllers\CustomerPortal\OrderConversationController;
use Modules\SupportTickets\Http\Controllers\CustomerPortal\SupportTicketController;

Route::prefix('customer/support-tickets')
    ->middleware(['auth:sanctum', EnsureUserType::class.':customer'])
    ->group(function (): void {
        Route::get('/form-options', [SupportTicketController::class, 'formOptions']);
        Route::get('/', [SupportTicketController::class, 'index']);
        Route::post('/', [SupportTicketController::class, 'store'])->middleware('throttle:10,1');
        Route::get('/{ticket}', [SupportTicketController::class, 'show'])->whereNumber('ticket');
        Route::get('/{ticket}/attachments/{attachment}/download', [SupportTicketController::class, 'downloadAttachment'])
            ->whereNumber(['ticket', 'attachment'])
            ->middleware('throttle:30,1');
        Route::post('/{ticket}/replies', [SupportTicketController::class, 'reply'])
            ->whereNumber('ticket')
            ->middleware('throttle:20,1');
        Route::post('/{ticket}/close', [SupportTicketController::class, 'close'])
            ->whereNumber('ticket')
            ->middleware('throttle:10,1');
    });

// The customer's conversation with us about one of their orders (shown on the order's page).
Route::prefix('customer/order-messages/{order}')
    ->whereNumber('order')
    ->middleware(['auth:sanctum', EnsureUserType::class.':customer'])
    ->group(function (): void {
        Route::get('/', [OrderConversationController::class, 'show'])->middleware('throttle:60,1');
        Route::post('/', [OrderConversationController::class, 'store'])->middleware('throttle:10,1,order-messages');
        Route::get('/attachments/{attachment}', [OrderConversationController::class, 'download'])->whereNumber('attachment')->middleware('throttle:30,1');
    });
