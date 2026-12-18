<?php

namespace Modules\TaskManagement\Models;

use App\Models\SettingOption;
use App\Models\User;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\MorphTo;
use Illuminate\Database\Eloquent\SoftDeletes;

class TaskManagementTask extends Model
{
    use SoftDeletes;

    protected $table = 'task_management_tasks';

    protected $fillable = [
        'title',
        'parent_id',
        'description',
        'related_type',
        'related_id',
        'priority',
        'status',
        'sort_order',
        'start_at',
        'deadline_at',
        'completed_at',
        'remind_at',
        'reminder_sent_at',
        'assigned_to',
        'created_by',
        'updated_by',
        'metadata',
    ];

    protected $casts = [
        'metadata' => 'array',
        'start_at' => 'datetime',
        'deadline_at' => 'datetime',
        'completed_at' => 'datetime',
        'remind_at' => 'datetime',
        'reminder_sent_at' => 'datetime',
    ];

    public function related(): MorphTo
    {
        return $this->morphTo();
    }

    public function parentTask(): BelongsTo
    {
        return $this->belongsTo(self::class, 'parent_id');
    }

    public function subtasks(): HasMany
    {
        return $this->hasMany(self::class, 'parent_id')->orderBy('deadline_at')->orderBy('id');
    }

    public function assignedStaff(): BelongsTo
    {
        return $this->belongsTo(User::class, 'assigned_to');
    }

    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }

    public function updater(): BelongsTo
    {
        return $this->belongsTo(User::class, 'updated_by');
    }

    public function comments(): HasMany
    {
        return $this->hasMany(TaskManagementComment::class, 'task_id');
    }

    public function attachments(): HasMany
    {
        return $this->hasMany(TaskManagementAttachment::class, 'task_id');
    }

    public function assignees(): HasMany
    {
        return $this->hasMany(TaskManagementTaskAssignee::class, 'task_id');
    }

    public function watchers(): HasMany
    {
        return $this->hasMany(TaskManagementTaskWatcher::class, 'task_id');
    }

    public function checklists(): HasMany
    {
        return $this->hasMany(TaskManagementTaskChecklist::class, 'task_id')->orderBy('sort_order')->orderBy('id');
    }

    public function tags(): BelongsToMany
    {
        return $this->belongsToMany(SettingOption::class, 'task_management_task_tag', 'task_id', 'tag_id')
            ->withTimestamps()
            ->orderBy('name');
    }

    public function reminders(): HasMany
    {
        return $this->hasMany(TaskManagementReminder::class, 'task_id');
    }

    public function activityLogs(): HasMany
    {
        return $this->hasMany(TaskManagementActivityLog::class, 'task_id');
    }
}
