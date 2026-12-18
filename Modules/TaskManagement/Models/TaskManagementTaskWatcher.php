<?php

namespace Modules\TaskManagement\Models;

use App\Models\User;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class TaskManagementTaskWatcher extends Model
{
    public const NOTIFY_IMPORTANT = 'important';
    public const NOTIFY_ALL = 'all';
    public const NOTIFY_MENTIONS = 'mentions';
    public const NOTIFY_MUTED = 'muted';

    protected $table = 'task_management_task_watchers';

    protected $fillable = [
        'task_id',
        'user_id',
        'added_by',
        'watched_at',
        'seen_at',
        'last_seen_at',
        'muted_at',
        'notify_level',
    ];

    protected $casts = [
        'watched_at' => 'datetime',
        'seen_at' => 'datetime',
        'last_seen_at' => 'datetime',
        'muted_at' => 'datetime',
    ];

    public function task(): BelongsTo
    {
        return $this->belongsTo(TaskManagementTask::class, 'task_id');
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function addedBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'added_by');
    }
}
