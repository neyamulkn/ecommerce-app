<?php

namespace Modules\HRM\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Shift extends Model
{
    protected $table = 'hrm_shifts';

    protected $fillable = [
        'name',
        'start_time',
        'end_time',
        'grace_minutes',
        'break_minutes',
        'half_day_threshold_minutes',
        'weekend_days',
        'overtime_eligible',
        'is_active',
    ];

    protected $casts = [
        'grace_minutes' => 'integer',
        'break_minutes' => 'integer',
        'half_day_threshold_minutes' => 'integer',
        'weekend_days' => 'array',
        'overtime_eligible' => 'boolean',
        'is_active' => 'boolean',
    ];

    public function scopeActive(Builder $query): Builder
    {
        return $query->where('is_active', true);
    }

    public function employees(): HasMany
    {
        return $this->hasMany(Employee::class);
    }
}
