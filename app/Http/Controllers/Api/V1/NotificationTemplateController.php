<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\Admin\NotificationTemplateIndexRequest;
use App\Http\Requests\Admin\UpdateNotificationEmailDesignRequest;
use App\Http\Requests\Admin\UpdateNotificationTemplateRequest;
use App\Http\Resources\Admin\NotificationTemplateResource;
use App\Models\NotificationTemplate;
use App\Services\NotificationTemplateService;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;

class NotificationTemplateController extends Controller
{
    public function __construct(private readonly NotificationTemplateService $templates) {}

    public function index(NotificationTemplateIndexRequest $request): JsonResponse
    {
        $templates = $this->templates->paginate(
            (string) $request->string('module')->trim() ?: null,
            $request->integer('per_page', 20),
        );

        return ApiResponse::paginated(
            $templates,
            NotificationTemplateResource::collection($templates->items()),
            'Notification templates retrieved successfully.'
        );
    }

    public function update(
        UpdateNotificationTemplateRequest $request,
        NotificationTemplate $notificationTemplate,
    ): JsonResponse {
        return ApiResponse::success(
            new NotificationTemplateResource($this->templates->update($notificationTemplate, $request->validated())),
            'Email template saved successfully.'
        );
    }

    public function design(): JsonResponse
    {
        return ApiResponse::success($this->templates->design(), 'Email design retrieved successfully.');
    }

    public function updateDesign(UpdateNotificationEmailDesignRequest $request): JsonResponse
    {
        return ApiResponse::success(
            $this->templates->updateDesign($request->validated()),
            'Shared email design saved successfully.'
        );
    }
}
