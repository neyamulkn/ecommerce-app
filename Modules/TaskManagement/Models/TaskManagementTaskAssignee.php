<?php

namespace Modules\TaskManagement\Models;

use App\Models\User;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class TaskManagementTaskAssignee extends Model
{
    public const ROLE_ASSIGNEE = 'assignee';
    public const ROLE_COLLABORATOR = 'collaborator';

    protected $table = 'task_management_task_assignees';

    protected $fillable = [
        'task_id',
        'user_id',
        'role',
        'assigned_by',
    ];

    public function task(): BelongsTo
    {
        return $this->belongsTo(TaskManagementTask::class, 'task_id');
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class, 'user_id');
    }

    public function assignedBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'assigned_by');
    }
}
