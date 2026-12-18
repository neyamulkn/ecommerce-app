<?php

namespace Modules\TaskManagement\Models;

use App\Models\User;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class TaskManagementActivityLog extends Model
{
    protected $table = 'task_management_activity_logs';

    protected $fillable = [
        'task_id',
        'user_id',
        'event',
        'label',
        'properties',
    ];

    protected $casts = [
        'properties' => 'array',
    ];

    public function task(): BelongsTo
    {
        return $this->belongsTo(TaskManagementTask::class, 'task_id');
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }
}
