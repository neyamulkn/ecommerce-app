<?php

namespace Modules\CRM\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\SoftDeletes;

class CrmPipelineStage extends Model
{
    use SoftDeletes;

    protected $fillable = [
        'entity_type',
        'key',
        'name',
        'color',
        'is_default',
        'is_won',
        'is_lost',
        'show_in_summary',
        'sort_order',
        'metadata',
    ];

    protected $casts = [
        'is_default' => 'boolean',
        'is_won' => 'boolean',
        'is_lost' => 'boolean',
        'show_in_summary' => 'boolean',
        'metadata' => 'array',
    ];
}
