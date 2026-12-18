<?php

namespace Modules\HRM\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class LeaveBalance extends Model
{
    protected $table = 'hrm_leave_balances';

    protected $fillable = [
        'employee_id',
        'leave_type_id',
        'year',
        'allocated',
        'used',
        'carried_forward',
    ];

    protected $casts = [
        'allocated' => 'decimal:1',
        'used' => 'decimal:1',
        'carried_forward' => 'decimal:1',
    ];

    protected $appends = ['remaining'];

    public function getRemainingAttribute(): float
    {
        return (float) $this->allocated + (float) $this->carried_forward - (float) $this->used;
    }

    public function employee(): BelongsTo
    {
        return $this->belongsTo(Employee::class);
    }

    public function leaveType(): BelongsTo
    {
        return $this->belongsTo(LeaveType::class);
    }
}
