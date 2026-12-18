<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\SoftDeletes;

class QueueFeatureSetting extends Model
{
    use SoftDeletes;

    protected $fillable = [
        'feature_key',
        'feature_name',
        'module_slug',
        'job_class',
        'is_enabled',
        'run_async',
        'queue_connection',
        'queue_name',
        'priority',
        'tries',
        'timeout',
        'delay_seconds',
        'max_exceptions',
        'backoff_seconds',
        'notes',
    ];

    protected function casts(): array
    {
        return [
            'is_enabled' => 'boolean',
            'run_async' => 'boolean',
        ];
    }
}
