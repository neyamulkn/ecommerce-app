<?php

use Addons\GoogleSheets\Http\Controllers\GoogleSheetWebhookController;
use Illuminate\Support\Facades\Route;

// Called by the Apps Script installed in the spreadsheet; authenticated by the X-Webhook-Secret header.
Route::post('google-sheets/webhook/{uuid}', GoogleSheetWebhookController::class)
    ->whereUuid('uuid')
    ->middleware('throttle:120,1');
