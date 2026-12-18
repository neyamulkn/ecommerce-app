<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class QueueWorkerHeartbeat extends Model
{
    protected $fillable = [
        'worker_name',
        'server_name',
        'queue_connection',
        'queues',
        'last_seen_at',
        'status',
        'memory_usage',
        'php_version',
        'app_version',
    ];

    protected function casts(): array
    {
        return [
            'queues' => 'array',
            'last_seen_at' => 'datetime',
        ];
    }
}
