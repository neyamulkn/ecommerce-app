<?php

namespace Modules\TaskManagement\Services;

use App\Models\User;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;
use Modules\TaskManagement\Models\TaskManagementComment;
use Modules\TaskManagement\Models\TaskManagementTask;

class TaskManagementTaskCommentService
{
    public function __construct(
        private readonly TaskManagementTaskService $tasks,
        private readonly TaskManagementNotificationService $notifications,
    ) {}

    public function list(TaskManagementTask $task, ?User $user = null): Collection
    {
        $this->tasks->authorizeAccess($task, $user);

        return $task->comments()
            ->whereNull('parent_id')
            ->with([
                'staff:id,name,email,photo',
                'attachments.media',
                'replies.staff:id,name,email,photo',
                'replies.attachments.media',
            ])
            ->latest('is_pinned')
            ->latest('created_at')
            ->get();
    }

    public function create(TaskManagementTask $task, array $data, ?User $user = null): TaskManagementComment
    {
        $this->tasks->authorizeAccess($task, $user);

        $comment = DB::transaction(function () use ($task, $data, $user): TaskManagementComment {
            $parentId = $data['parent_id'] ?? null;
            if ($parentId) {
                $this->ensureParentBelongsToTask($task, (int) $parentId);
            }

            $comment = $task->comments()->create([
                'parent_id' => $parentId,
                'staff_id' => $user?->id,
                'body' => $data['body'] ?? null,
            ]);

            $this->syncAttachments($comment, $data['attachments'] ?? []);
            $this->tasks->recordActivity($task, 'comment_added', 'Comment added', $user?->id, [
                'comment_id' => $comment->id,
                'parent_id' => $comment->parent_id,
            ]);

            return $this->freshComment($comment);
        });

        $this->notifications->commentCreated($task, $comment, $user);

        return $comment;
    }

    public function update(TaskManagementTask $task, TaskManagementComment $comment, array $data, ?User $user = null): TaskManagementComment
    {
        $this->authorizeComment($task, $comment, $user);

        return DB::transaction(function () use ($task, $comment, $data, $user): TaskManagementComment {
            $comment->update([
                'body' => $data['body'] ?? null,
            ]);

            $this->syncAttachments($comment, $data['attachments'] ?? []);
            $this->tasks->recordActivity($task, 'comment_updated', 'Comment updated', $user?->id, [
                'comment_id' => $comment->id,
            ]);

            return $this->freshComment($comment);
        });
    }

    public function delete(TaskManagementTask $task, TaskManagementComment $comment, ?User $user = null): void
    {
        $this->authorizeComment($task, $comment, $user);
        DB::transaction(function () use ($task, $comment, $user): void {
            $commentId = $comment->id;
            $this->deleteBranch($comment);
            $this->tasks->recordActivity($task, 'comment_deleted', 'Comment deleted', $user?->id, [
                'comment_id' => $commentId,
            ]);
        });
    }

    public function pin(TaskManagementTask $task, TaskManagementComment $comment, bool $isPinned, ?User $user = null): TaskManagementComment
    {
        $this->authorizeComment($task, $comment, $user);

        if ($comment->parent_id) {
            throw ValidationException::withMessages([
                'comment' => 'Only parent comments can be pinned.',
            ]);
        }

        return DB::transaction(function () use ($task, $comment, $isPinned, $user): TaskManagementComment {
            if ($isPinned) {
                TaskManagementComment::query()
                    ->where('task_id', $task->id)
                    ->whereNull('parent_id')
                    ->where('is_pinned', true)
                    ->whereKeyNot($comment->id)
                    ->update(['is_pinned' => false]);
            }

            $comment->update(['is_pinned' => $isPinned]);
            $this->tasks->recordActivity($task, $isPinned ? 'comment_pinned' : 'comment_unpinned', $isPinned ? 'Comment pinned' : 'Comment unpinned', $user?->id, [
                'comment_id' => $comment->id,
            ]);

            return $this->freshComment($comment);
        });
    }

    private function authorizeComment(TaskManagementTask $task, TaskManagementComment $comment, ?User $user): void
    {
        $this->tasks->authorizeAccess($task, $user);

        if ((int) $comment->task_id !== (int) $task->id) {
            throw ValidationException::withMessages([
                'comment' => 'The selected comment does not belong to this task.',
            ]);
        }
    }

    private function ensureParentBelongsToTask(TaskManagementTask $task, int $parentId): void
    {
        $validParent = TaskManagementComment::query()
            ->whereKey($parentId)
            ->where('task_id', $task->id)
            ->whereNull('parent_id')
            ->exists();

        if (! $validParent) {
            throw ValidationException::withMessages([
                'parent_id' => 'The selected parent comment does not belong to this task.',
            ]);
        }
    }

    private function syncAttachments(TaskManagementComment $comment, array $attachments): void
    {
        $rows = collect($attachments)
            ->pluck('media_id')
            ->filter()
            ->unique()
            ->values()
            ->map(fn (int|string $mediaId, int $index): array => [
                'comment_id' => $comment->id,
                'media_id' => (int) $mediaId,
                'sort_order' => $index,
                'created_at' => now(),
                'updated_at' => now(),
            ])
            ->all();

        $comment->attachments()->delete();

        if ($rows !== []) {
            $comment->attachments()->insert($rows);
        }
    }

    private function deleteBranch(TaskManagementComment $comment): void
    {
        $comment->replies()->get()->each(fn (TaskManagementComment $reply) => $this->deleteBranch($reply));
        $comment->attachments()->delete();
        $comment->delete();
    }

    private function freshComment(TaskManagementComment $comment): TaskManagementComment
    {
        return $comment->refresh()->load([
            'staff:id,name,email,photo',
            'attachments.media',
            'replies.staff:id,name,email,photo',
            'replies.attachments.media',
        ]);
    }

}
