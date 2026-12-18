<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\SoftDeletes;

class QueueScheduleSetting extends Model
{
    use SoftDeletes;

    protected $fillable = [
        'command_name',
        'is_enabled',
        'frequency',
        'cron_expression',
        'timezone',
        'run_on_queue',
        'queue_name',
        'parameters',
        'last_run_at',
    ];

    protected function casts(): array
    {
        return [
            'is_enabled' => 'boolean',
            'run_on_queue' => 'boolean',
            'parameters' => 'array',
            'last_run_at' => 'datetime',
        ];
    }
}
