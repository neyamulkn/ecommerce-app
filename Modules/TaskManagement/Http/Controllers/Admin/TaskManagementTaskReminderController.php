<?php

namespace Modules\TaskManagement\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Modules\TaskManagement\Http\Requests\TaskManagementTaskReminderRequest;
use Modules\TaskManagement\Http\Resources\TaskManagementTaskReminderResource;
use Modules\TaskManagement\Models\TaskManagementReminder;
use Modules\TaskManagement\Models\TaskManagementTask;
use Modules\TaskManagement\Services\TaskManagementTaskReminderService;

class TaskManagementTaskReminderController extends Controller
{
    public function __construct(private readonly TaskManagementTaskReminderService $reminders)
    {
    }

    public function index(Request $request, TaskManagementTask $task): JsonResponse
    {
        return ApiResponse::success(
            TaskManagementTaskReminderResource::collection($this->reminders->list($task, $request->user()))
        );
    }

    public function store(TaskManagementTaskReminderRequest $request, TaskManagementTask $task): JsonResponse
    {
        $reminder = $this->reminders->create($task, $request->validated(), $request->user());

        return ApiResponse::success(new TaskManagementTaskReminderResource($reminder), 'Reminder added successfully.', 201);
    }

    public function update(TaskManagementTaskReminderRequest $request, TaskManagementTask $task, TaskManagementReminder $reminder): JsonResponse
    {
        $reminder = $this->reminders->update($task, $reminder, $request->validated(), $request->user());

        return ApiResponse::success(new TaskManagementTaskReminderResource($reminder), 'Reminder updated successfully.');
    }

    public function destroy(Request $request, TaskManagementTask $task, TaskManagementReminder $reminder): JsonResponse
    {
        $this->reminders->delete($task, $reminder, $request->user());

        return ApiResponse::success(message: 'Reminder deleted successfully.');
    }
}
