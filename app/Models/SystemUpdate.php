<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class SystemUpdate extends Model
{
    protected $fillable = [
        'current_version',
        'target_version',
        'type',
        'status',
        'backup_status',
        'backup_path',
        'rollback_status',
        'rollback_message',
        'rolled_back_at',
        'message',
        'metadata',
    ];

    protected $casts = [
        'metadata' => 'array',
        'rolled_back_at' => 'datetime',
    ];
}
