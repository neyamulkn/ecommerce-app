<?php

use Illuminate\Support\Facades\Route;
use Modules\Conversations\Http\Controllers\WebhookController;

Route::prefix('conversations')->middleware('throttle:120,1')->group(function (): void {
    Route::get('webhook/{channel}', [WebhookController::class, 'verify']);
    Route::post('webhook/{channel}', [WebhookController::class, 'receive']);
});

// Kept so WhatsApp callback URLs already configured in the Meta App Dashboard
// keep working after the module was generalised to multiple channels.
Route::prefix('whatsapp')->middleware('throttle:120,1')->group(function (): void {
    Route::get('webhook', [WebhookController::class, 'verify']);
    Route::post('webhook', [WebhookController::class, 'receive']);
});
