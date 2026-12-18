<?php

namespace Modules\HRM\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Str;

class EmploymentType extends Model
{
    protected $table = 'hrm_employment_types';

    protected $fillable = [
        'name',
        'code',
        'has_probation_period',
        'has_contract_end_date',
        'is_active',
    ];

    protected $casts = [
        'has_probation_period' => 'boolean',
        'has_contract_end_date' => 'boolean',
        'is_active' => 'boolean',
    ];

    protected static function booted(): void
    {
        static::creating(function (EmploymentType $employmentType): void {
            if ($employmentType->code) {
                return;
            }

            $baseCode = Str::slug($employmentType->name, '_') ?: 'employment_type';
            $code = $baseCode;
            $suffix = 2;

            while (static::query()->where('code', $code)->exists()) {
                $code = $baseCode.'_'.$suffix;
                $suffix++;
            }

            $employmentType->code = $code;
        });
    }

    public function scopeActive(Builder $query): Builder
    {
        return $query->where('is_active', true);
    }
}
