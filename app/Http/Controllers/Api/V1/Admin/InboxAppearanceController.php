<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Http\Controllers\Controller;
use App\Http\Requests\Admin\UpdateInboxAppearanceRequest;
use App\Services\Inbox\InboxAppearanceSettingsService;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;

class InboxAppearanceController extends Controller
{
    public function __construct(private readonly InboxAppearanceSettingsService $settings) {}

    public function show(): JsonResponse
    {
        return ApiResponse::success($this->settings->get());
    }

    public function update(UpdateInboxAppearanceRequest $request): JsonResponse
    {
        return ApiResponse::success(
            $this->settings->update($request->validated()),
            'Inbox appearance updated successfully.',
        );
    }
}
