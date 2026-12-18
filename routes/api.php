<?php

use App\Http\Controllers\Api\V1\AuthorUpdateController;
use Illuminate\Support\Facades\Route;

/*
|--------------------------------------------------------------------------
| API Routes
|--------------------------------------------------------------------------
*/

Route::post('/update/check', [AuthorUpdateController::class, 'check']);
