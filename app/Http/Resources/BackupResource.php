<?php

namespace App\Http\Resources;

use App\Services\Backup\BackupCompatibilityService;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class BackupResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        $startedAt = $this->started_at;
        $finishedAt = $this->finished_at;
        $restoreIssue = app(BackupCompatibilityService::class)->restoreIssue($this->resource);

        return [
            'id' => $this->id,
            'name' => $this->name,
            'type' => $this->type,
            'disk' => $this->disk,
            'path' => $this->path ? basename($this->path) : null,
            'size' => (int) $this->size,
            'status' => $this->status,
            'cancel_requested' => (bool) $this->cancel_requested,
            'progress_percent' => (int) $this->progress_percent,
            'current_step' => $this->current_step,
            'processed_files' => (int) $this->processed_files,
            'total_files' => (int) $this->total_files,
            'note' => $this->note,
            'error_message' => $this->error_message,
            'created_by' => $this->creator?->name,
            'started_at' => $startedAt,
            'finished_at' => $finishedAt,
            'canceled_at' => $this->canceled_at,
            'duration_seconds' => $startedAt && $finishedAt ? $startedAt->diffInSeconds($finishedAt) : null,
            'created_at' => $this->created_at,
            'app_version' => $this->restore_metadata['app_version'] ?? null,
            'can_restore' => $restoreIssue === null,
            'restore_issue' => $restoreIssue,
        ];
    }
}
