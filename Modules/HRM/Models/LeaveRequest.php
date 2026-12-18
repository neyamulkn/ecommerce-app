<?php

namespace Modules\HRM\Models;

use App\Models\User;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class LeaveRequest extends Model
{
    protected $table = 'hrm_leave_requests';

    protected $fillable = [
        'employee_id',
        'manager_id',
        'leave_type_id',
        'start_date',
        'end_date',
        'half_day',
        'half_day_period',
        'days',
        'reason',
        'attachment',
        'status',
        'requires_manager_step',
        'manager_step_is_final',
        'manager_decided_at',
        'manager_comment',
        'approver_id',
        'approval_comment',
        'decided_at',
        'cancelled_by',
        'cancelled_at',
        'cancellation_reason',
    ];

    protected $casts = [
        'start_date' => 'date',
        'end_date' => 'date',
        'half_day' => 'boolean',
        'days' => 'decimal:1',
        'requires_manager_step' => 'boolean',
        'manager_step_is_final' => 'boolean',
        'manager_decided_at' => 'datetime',
        'decided_at' => 'datetime',
        'cancelled_at' => 'datetime',
    ];

    protected $appends = ['attachment_url'];

    public function getAttachmentUrlAttribute(): ?string
    {
        return $this->attachment ? asset('storage/'.ltrim($this->attachment, '/')) : null;
    }

    public function employee(): BelongsTo
    {
        return $this->belongsTo(Employee::class);
    }

    public function leaveType(): BelongsTo
    {
        return $this->belongsTo(LeaveType::class);
    }

    public function approver(): BelongsTo
    {
        return $this->belongsTo(User::class, 'approver_id');
    }

    public function manager(): BelongsTo
    {
        return $this->belongsTo(User::class, 'manager_id');
    }

    public function cancelledBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'cancelled_by');
    }

    public function scopeActiveStatus(Builder $query): Builder
    {
        return $query->whereIn('status', ['pending', 'manager_approved', 'approved']);
    }

    public function scopeOverlapping(Builder $query, string $start, string $end): Builder
    {
        return $query->where('start_date', '<=', $end)->where('end_date', '>=', $start);
    }
}
