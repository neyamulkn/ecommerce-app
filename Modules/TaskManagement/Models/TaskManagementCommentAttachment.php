<?php

namespace Modules\TaskManagement\Models;

use App\Models\Media;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class TaskManagementCommentAttachment extends Model
{
    protected $table = 'task_management_comment_attachments';

    protected $fillable = [
        'comment_id',
        'media_id',
        'sort_order',
    ];

    public function comment(): BelongsTo
    {
        return $this->belongsTo(TaskManagementComment::class, 'comment_id');
    }

    public function media(): BelongsTo
    {
        return $this->belongsTo(Media::class, 'media_id');
    }
}
