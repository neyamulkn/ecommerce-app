<?php

namespace Modules\HRM\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class Holiday extends Model
{
    protected $table = 'hrm_holidays';

    protected $fillable = [
        'name',
        'date',
        'end_date',
        'branch_id',
        'is_optional',
        'is_recurring',
    ];

    protected $casts = [
        'date' => 'date',
        'end_date' => 'date',
        'is_optional' => 'boolean',
        'is_recurring' => 'boolean',
    ];

    public function branch(): BelongsTo
    {
        return $this->belongsTo(Branch::class);
    }
}
