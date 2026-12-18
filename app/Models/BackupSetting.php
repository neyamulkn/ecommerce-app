<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class BackupSetting extends Model
{
    protected $fillable = [
        'auto_backup_enabled',
        'auto_backup_type',
        'auto_backup_frequency',
        'auto_backup_time',
        'backup_disk',
        'retention_limit',
        'auto_delete_old_backups',
        'notify_on_success',
        'notify_on_failure',
        'backup_before_update',
    ];

    protected $casts = [
        'auto_backup_enabled' => 'boolean',
        'retention_limit' => 'integer',
        'auto_delete_old_backups' => 'boolean',
        'notify_on_success' => 'boolean',
        'notify_on_failure' => 'boolean',
        'backup_before_update' => 'boolean',
    ];

    public static function current(): self
    {
        return static::query()->firstOrCreate([], [
            'auto_backup_enabled' => false,
            'auto_backup_type' => 'database',
            'auto_backup_frequency' => 'daily',
            'auto_backup_time' => '02:00:00',
            'backup_disk' => 'local',
            'retention_limit' => 10,
            'auto_delete_old_backups' => true,
            'notify_on_success' => false,
            'notify_on_failure' => true,
            'backup_before_update' => true,
        ]);
    }
}
