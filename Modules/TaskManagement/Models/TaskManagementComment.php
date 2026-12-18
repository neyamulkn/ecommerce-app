<?php

namespace Modules\TaskManagement\Models;

use App\Models\User;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;

class TaskManagementComment extends Model
{
    use SoftDeletes;

    protected $table = 'task_management_comments';

    protected $fillable = [
        'task_id',
        'parent_id',
        'staff_id',
        'body',
        'is_pinned',
    ];

    protected $casts = [
        'is_pinned' => 'boolean',
    ];

    public function task(): BelongsTo
    {
        return $this->belongsTo(TaskManagementTask::class, 'task_id');
    }

    public function parent(): BelongsTo
    {
        return $this->belongsTo(self::class, 'parent_id');
    }

    public function replies(): HasMany
    {
        return $this->hasMany(self::class, 'parent_id')->oldest();
    }

    public function staff(): BelongsTo
    {
        return $this->belongsTo(User::class, 'staff_id');
    }

    public function attachments(): HasMany
    {
        return $this->hasMany(TaskManagementCommentAttachment::class, 'comment_id')->orderBy('sort_order');
    }
}
