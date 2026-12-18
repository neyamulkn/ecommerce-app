<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\Admin\Notifications\ToggleNotificationRuleRequest;
use App\Http\Requests\Admin\Notifications\UpdateNotificationRuleTextRequest;
use App\Models\NotificationTemplate;
use App\Services\Notifications\NotificationRuleService;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;

class NotificationRuleController extends Controller
{
    public function __construct(private readonly NotificationRuleService $rules) {}

    public function index(): JsonResponse
    {
        return ApiResponse::success($this->rules->catalog());
    }

    public function toggle(ToggleNotificationRuleRequest $request, NotificationTemplate $notificationTemplate): JsonResponse
    {
        $row = $this->rules->setEnabled($notificationTemplate, $request->validated('channel'), $request->boolean('enabled'));

        return ApiResponse::success($row, 'Notification rule updated.');
    }

    public function updateText(UpdateNotificationRuleTextRequest $request, NotificationTemplate $notificationTemplate): JsonResponse
    {
        $row = $this->rules->updateText(
            $notificationTemplate,
            $request->validated('channel'),
            $request->validated('body'),
            $request->validated('provider_template'),
        );

        return ApiResponse::success($row, 'Message text saved.');
    }
}
