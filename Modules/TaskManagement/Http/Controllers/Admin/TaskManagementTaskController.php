<?php

namespace Modules\TaskManagement\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Support\ApiResponse;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Modules\TaskManagement\Http\Requests\TaskManagementTaskReorderRequest;
use Modules\TaskManagement\Http\Requests\TaskManagementTaskBulkActionRequest;
use Modules\TaskManagement\Http\Requests\TaskManagementSubtaskRequest;
use Modules\TaskManagement\Http\Requests\TaskManagementTaskRequest;
use Modules\TaskManagement\Http\Resources\TaskManagementTaskResource;
use Modules\TaskManagement\Models\TaskManagementTask;
use Modules\TaskManagement\Services\TaskManagementDashboardService;
use Modules\TaskManagement\Services\TaskManagementTaskService;

class TaskManagementTaskController extends Controller
{
    public function __construct(
        private readonly TaskManagementTaskService $tasks,
        private readonly TaskManagementDashboardService $dashboard,
    )
    {
    }

    public function index(Request $request): JsonResponse
    {
        $this->ensurePermission($request, 'view');

        $items = $this->tasks->list($request->query(), $request->user());
        $scopeCounts = $this->dashboard->quickScopeCounts($request->query(), $request->user());

        return ApiResponse::success([
            'items' => TaskManagementTaskResource::collection($items->items()),
            'meta' => ApiResponse::paginationMeta($items),
            'scope_counts' => $scopeCounts,
        ]);
    }

    public function store(TaskManagementTaskRequest $request): JsonResponse
    {
        $this->ensurePermission($request, 'create');

        $validated = $this->authorizeTaskCreateExtras($request, $request->validated());

        $task = $this->tasks->create($validated, $request->user());

        return ApiResponse::success(new TaskManagementTaskResource($task), 'Task created successfully.', 201);
    }

    public function show(Request $request, TaskManagementTask $task): JsonResponse
    {
        $this->ensureAuthenticated($request);

        return ApiResponse::success(new TaskManagementTaskResource($this->tasks->find($task->id, $request->user())));
    }

    public function update(TaskManagementTaskRequest $request, TaskManagementTask $task): JsonResponse
    {
        $validated = $this->authorizeTaskUpdate($request, $task, $request->validated());

        $task = $this->tasks->update($task, $validated, $request->user());

        return ApiResponse::success(new TaskManagementTaskResource($task), 'Task updated successfully.');
    }

    public function destroy(Request $request, TaskManagementTask $task): JsonResponse
    {
        $this->ensurePermission($request, 'delete');

        $this->tasks->delete($task, $request->user());

        return ApiResponse::success(message: 'Task deleted successfully.');
    }

    public function reorder(TaskManagementTaskReorderRequest $request): JsonResponse
    {
        $this->ensurePermission($request, 'edit');

        $tasks = $this->tasks->reorder($request->validated('tasks'), $request->user());

        return ApiResponse::success(TaskManagementTaskResource::collection($tasks), 'Task order updated successfully.');
    }

    public function storeSubtask(TaskManagementSubtaskRequest $request, TaskManagementTask $task): JsonResponse
    {
        $this->ensurePermission($request, 'subtasks');

        $task = $this->tasks->createSubtask($task, $request->validated(), $request->user());

        return ApiResponse::success(new TaskManagementTaskResource($task), 'Subtask created successfully.', 201);
    }

    public function updateSubtask(TaskManagementSubtaskRequest $request, TaskManagementTask $task, TaskManagementTask $subtask): JsonResponse
    {
        $this->ensureAuthenticated($request);

        $task = $this->tasks->updateSubtask($task, $subtask, $request->validated(), $request->user());

        return ApiResponse::success(new TaskManagementTaskResource($task), 'Subtask updated successfully.');
    }

    public function destroySubtask(Request $request, TaskManagementTask $task, TaskManagementTask $subtask): JsonResponse
    {
        $this->ensurePermission($request, 'subtasks');

        $task = $this->tasks->deleteSubtask($task, $subtask, $request->user());

        return ApiResponse::success(new TaskManagementTaskResource($task), 'Subtask deleted successfully.');
    }

    public function assign(Request $request, TaskManagementTask $task): JsonResponse
    {
        $this->ensurePermission($request, 'assign');

        $validated = $request->validate([
            'assignee_ids' => ['nullable', 'array'],
            'assignee_ids.*' => ['integer', Rule::exists('users', 'id')->where('user_type', 'admin')],
        ]);

        $task = $this->tasks->assign($task, $validated['assignee_ids'] ?? [], $request->user());

        return ApiResponse::success(new TaskManagementTaskResource($task), 'Task assignees updated successfully.');
    }

    public function watchers(Request $request, TaskManagementTask $task): JsonResponse
    {
        $this->ensurePermission($request, 'watchers');

        $validated = $request->validate([
            'watchers' => ['nullable', 'array', 'max:100'],
            'watchers.*.user_id' => ['required', 'integer', Rule::exists('users', 'id')->where('user_type', 'admin')],
            'watchers.*.notify_level' => ['nullable', Rule::in(['important', 'all', 'mentions', 'muted'])],
            'watchers.*.watched_at' => ['nullable', 'date'],
            'watchers.*.seen_at' => ['nullable', 'date'],
            'watchers.*.last_seen_at' => ['nullable', 'date'],
        ]);

        $task = $this->tasks->syncWatchers($task, $validated['watchers'] ?? [], $request->user());

        return ApiResponse::success(new TaskManagementTaskResource($task), 'Task watchers updated successfully.');
    }

    public function watch(Request $request, TaskManagementTask $task): JsonResponse
    {
        $this->ensurePermission($request, 'view');

        $task = $this->tasks->watch($task, $request->user());

        return ApiResponse::success(new TaskManagementTaskResource($task), 'You are now watching this task.');
    }

    public function unwatch(Request $request, TaskManagementTask $task): JsonResponse
    {
        $this->ensurePermission($request, 'view');

        $task = $this->tasks->unwatch($task, $request->user());

        return ApiResponse::success(new TaskManagementTaskResource($task), 'You are no longer watching this task.');
    }

    public function complete(Request $request, TaskManagementTask $task): JsonResponse
    {
        $this->ensurePermission($request, 'edit');

        $task = $this->tasks->complete($task, $request->user());

        return ApiResponse::success(new TaskManagementTaskResource($task), 'Task marked as completed.');
    }

    public function reopen(Request $request, TaskManagementTask $task): JsonResponse
    {
        $this->ensurePermission($request, 'edit');

        $task = $this->tasks->reopen($task, $request->user());

        return ApiResponse::success(new TaskManagementTaskResource($task), 'Task reopened successfully.');
    }

    public function archive(Request $request, TaskManagementTask $task): JsonResponse
    {
        $this->ensurePermission($request, 'edit');

        $task = $this->tasks->archive($task, $request->user());

        return ApiResponse::success(new TaskManagementTaskResource($task), 'Task archived successfully.');
    }

    public function bulkAction(TaskManagementTaskBulkActionRequest $request): JsonResponse
    {
        $payload = $request->validated();
        $permissionAction = match ($payload['action']) {
            'assign' => 'assign',
            'delete' => 'delete',
            default => 'edit',
        };
        $this->ensurePermission($request, $permissionAction);
        $result = $this->tasks->bulkAction($payload, $request->user());

        return ApiResponse::success(
            $result,
            "{$result['processed_count']} tasks updated; {$result['skipped_count']} skipped."
        );
    }

    private function ensurePermission(Request $request, string $action): void
    {
        $user = $this->ensureAuthenticated($request);

        $permission = match ($action) {
            'view' => 'task-management-tasks',
            'assign' => 'task-management-tasks-assign',
            'watchers' => 'task-management-tasks-watchers',
            default => 'task-management-tasks-' . $action,
        };

        $hasPermission = $action === 'view'
            ? $user->hasPermission($permission) || $user->hasPermission('task-management-tasks-manage')
            : $user->hasPermission($permission);

        if (! $hasPermission) {
            throw new AuthorizationException();
        }
    }

    private function authorizeTaskUpdate(Request $request, TaskManagementTask $task, array $data): array
    {
        $user = $this->ensureAuthenticated($request);

        $requiredPermissions = [];

        if (array_key_exists('assigned_to', $data) || array_key_exists('assignee_ids', $data)) {
            $requiredPermissions[] = 'task-management-tasks-assign';
        }

        if (array_key_exists('checklist', $data)) {
            $requiredPermissions[] = 'task-management-tasks-checklists';
        }

        if (array_key_exists('attachments', $data)) {
            $requiredPermissions[] = 'task-management-tasks-attachments';
        }

        if (array_key_exists('tags', $data) || array_key_exists('tag_ids', $data)) {
            $requiredPermissions[] = 'task-management-tasks-tags';
        }

        if ($this->hasEditableTaskDetailChanges($task, $data)) {
            $requiredPermissions[] = 'task-management-tasks-edit';
        }

        foreach (array_unique($requiredPermissions) as $permission) {
            if (! $user->hasPermission($permission)) {
                throw new AuthorizationException();
            }
        }

        if (! $user->hasPermission('task-management-tasks-edit')
            && array_key_exists('metadata', $data)
            && array_key_exists('checklist', $data)) {
            unset($data['metadata']);
        }

        return $data;
    }

    private function authorizeTaskCreateExtras(Request $request, array $data): array
    {
        $user = $this->ensureAuthenticated($request);

        $requiredPermissions = [];

        if (array_key_exists('assigned_to', $data) || array_key_exists('assignee_ids', $data)) {
            $requiredPermissions[] = 'task-management-tasks-assign';
        }

        if (array_key_exists('tags', $data) || array_key_exists('tag_ids', $data)) {
            $requiredPermissions[] = 'task-management-tasks-tags';
        }

        foreach (array_unique($requiredPermissions) as $permission) {
            if (! $user->hasPermission($permission)) {
                throw new AuthorizationException();
            }
        }

        return $data;
    }

    private function hasEditableTaskDetailChanges(TaskManagementTask $task, array $data): bool
    {
        $fields = [
            'title',
            'description',
            'related_type',
            'related_id',
            'priority',
            'status',
            'start_at',
            'deadline_at',
            'completed_at',
            'remind_at',
            'metadata',
        ];

        foreach ($fields as $field) {
            if (! array_key_exists($field, $data)) {
                continue;
            }

            if ($field === 'metadata' && ! array_key_exists('checklist', $data)) {
                return true;
            }

            if ($field === 'metadata') {
                continue;
            }

            if ((string) ($task->{$field} ?? '') !== (string) ($data[$field] ?? '')) {
                return true;
            }
        }

        return false;
    }

    private function ensureAuthenticated(Request $request)
    {
        $user = $request->user();

        if (! $user) {
            throw new AuthorizationException();
        }

        return $user;
    }
}
