<?php

namespace Modules\CRM\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\MorphTo;
use Illuminate\Database\Eloquent\SoftDeletes;
use Modules\CRM\Models\Concerns\BelongsToCrmStaff;

class CrmFollowUp extends Model
{
    use BelongsToCrmStaff;
    use SoftDeletes;

    protected $fillable = [
        'follow_up_type',
        'related_type',
        'related_id',
        'follow_up_at',
        'description',
        'status',
        'result',
        'completed_at',
        'next_follow_up_at',
        'remind_at',
        'reminder_offset_minutes',
        'reminder_channels',
        'reminder_sent_at',
        'assigned_to',
        'created_by',
        'updated_by',
        'metadata',
    ];

    protected $casts = [
        'follow_up_at' => 'datetime',
        'completed_at' => 'datetime',
        'next_follow_up_at' => 'datetime',
        'remind_at' => 'datetime',
        'reminder_offset_minutes' => 'integer',
        'reminder_channels' => 'array',
        'reminder_sent_at' => 'datetime',
        'metadata' => 'array',
    ];

    public function related(): MorphTo
    {
        return $this->morphTo();
    }
}
