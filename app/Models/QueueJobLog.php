<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class QueueJobLog extends Model
{
    protected $fillable = [
        'job_uuid',
        'job_name',
        'feature_key',
        'queue_connection',
        'queue_name',
        'status',
        'attempts',
        'started_at',
        'finished_at',
        'runtime_ms',
        'error_message',
        'payload_summary',
        'created_by',
    ];

    protected function casts(): array
    {
        return [
            'started_at' => 'datetime',
            'finished_at' => 'datetime',
            'payload_summary' => 'array',
        ];
    }

    public function user()
    {
        return $this->belongsTo(User::class, 'created_by');
    }
}
