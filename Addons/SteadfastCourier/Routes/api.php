<?php

use Addons\SteadfastCourier\Http\Controllers\SteadfastWebhookController;
use Illuminate\Support\Facades\Route;

// Called by Steadfast; every request is signed with the webhook token.
Route::post('steadfast-courier/webhook', SteadfastWebhookController::class)->middleware('throttle:600,1');
