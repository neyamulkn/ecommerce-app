<?php

namespace Modules\TaskManagement\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Modules\TaskManagement\Http\Requests\TaskManagementTaskCommentRequest;
use Modules\TaskManagement\Http\Resources\TaskManagementTaskCommentResource;
use Modules\TaskManagement\Models\TaskManagementComment;
use Modules\TaskManagement\Models\TaskManagementTask;
use Modules\TaskManagement\Services\TaskManagementTaskCommentService;

class TaskManagementTaskCommentController extends Controller
{
    public function __construct(private readonly TaskManagementTaskCommentService $comments)
    {
    }

    public function index(Request $request, TaskManagementTask $task): JsonResponse
    {
        return ApiResponse::success(
            TaskManagementTaskCommentResource::collection($this->comments->list($task, $request->user()))
        );
    }

    public function store(TaskManagementTaskCommentRequest $request, TaskManagementTask $task): JsonResponse
    {
        $comment = $this->comments->create($task, $request->validated(), $request->user());

        return ApiResponse::success(new TaskManagementTaskCommentResource($comment), 'Comment posted successfully.', 201);
    }

    public function update(TaskManagementTaskCommentRequest $request, TaskManagementTask $task, TaskManagementComment $comment): JsonResponse
    {
        $comment = $this->comments->update($task, $comment, $request->validated(), $request->user());

        return ApiResponse::success(new TaskManagementTaskCommentResource($comment), 'Comment updated successfully.');
    }

    public function pin(Request $request, TaskManagementTask $task, TaskManagementComment $comment): JsonResponse
    {
        $validated = $request->validate([
            'is_pinned' => ['required', 'boolean'],
        ]);

        $comment = $this->comments->pin($task, $comment, (bool) $validated['is_pinned'], $request->user());

        return ApiResponse::success(
            new TaskManagementTaskCommentResource($comment),
            $comment->is_pinned ? 'Comment pinned successfully.' : 'Comment unpinned successfully.'
        );
    }

    public function destroy(Request $request, TaskManagementTask $task, TaskManagementComment $comment): JsonResponse
    {
        $this->comments->delete($task, $comment, $request->user());

        return ApiResponse::success(message: 'Comment deleted successfully.');
    }
}
