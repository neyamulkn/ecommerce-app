<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class QueueGlobalSetting extends Model
{
    /** Who works the queue: the scheduler cron itself, Supervisor, or a separate worker cron. */
    public const WORKER_SCHEDULER = 'scheduler';

    public const WORKER_METHODS = [self::WORKER_SCHEDULER, 'supervisor', 'cron'];

    protected $attributes = [
        'worker_method' => self::WORKER_SCHEDULER,
    ];

    protected $fillable = [
        'is_enabled',
        'default_connection',
        'default_queue',
        'async_enabled',
        'worker_method',
        'default_tries',
        'default_timeout',
        'default_delay_seconds',
        'failed_job_retention_days',
        'job_log_retention_days',
        'health_check_enabled',
        'notify_admin_on_failure',
        'maintenance_mode',
        'priority_order',
        'notification_settings',
    ];

    protected function casts(): array
    {
        return [
            'is_enabled' => 'boolean',
            'async_enabled' => 'boolean',
            'health_check_enabled' => 'boolean',
            'notify_admin_on_failure' => 'boolean',
            'maintenance_mode' => 'boolean',
            'priority_order' => 'array',
            'notification_settings' => 'array',
        ];
    }

    public static function current(): self
    {
        return static::query()->firstOrCreate([], [
            'default_connection' => config('queue.default', 'database'),
            'default_queue' => 'default',
            'priority_order' => ['high', 'default', 'bulk', 'low'],
        ]);
    }
}
