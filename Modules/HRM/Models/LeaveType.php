<?php

namespace Modules\HRM\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;

class LeaveType extends Model
{
    protected $table = 'hrm_leave_types';

    protected $fillable = [
        'name',
        'code',
        'is_paid',
        'annual_days',
        'carry_forward_max',
        'is_active',
    ];

    protected $casts = [
        'is_paid' => 'boolean',
        'annual_days' => 'decimal:1',
        'carry_forward_max' => 'decimal:1',
        'is_active' => 'boolean',
    ];

    public function scopeActive(Builder $query): Builder
    {
        return $query->where('is_active', true);
    }
}
