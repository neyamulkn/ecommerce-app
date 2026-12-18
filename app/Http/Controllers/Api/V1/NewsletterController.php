<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\NewsletterSubscribeRequest;
use App\Services\NewsletterService;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;

class NewsletterController extends Controller
{
    public function store(NewsletterSubscribeRequest $request, NewsletterService $newsletter): JsonResponse
    {
        $newsletter->subscribe($request->validated());

        return ApiResponse::success(null, 'Thanks for subscribing!');
    }
}
