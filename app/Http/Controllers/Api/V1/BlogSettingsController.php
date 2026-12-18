<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\BlogSettingsRequest;
use App\Services\BlogService;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;

class BlogSettingsController extends Controller
{
    public function __construct(private readonly BlogService $blogs) {}

    public function show(): JsonResponse
    {
        return ApiResponse::success($this->blogs->settings());
    }

    public function update(BlogSettingsRequest $request): JsonResponse
    {
        return ApiResponse::success($this->blogs->saveSettings($request->validated()), 'Blog settings updated.');
    }
}
