<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;

class Backup extends Model
{
    use SoftDeletes;

    protected $fillable = [
        'name',
        'type',
        'disk',
        'path',
        'size',
        'status',
        'cancel_requested',
        'progress_percent',
        'current_step',
        'processed_files',
        'total_files',
        'note',
        'error_message',
        'created_by',
        'started_at',
        'finished_at',
        'canceled_at',
        'restore_metadata',
    ];

    protected $casts = [
        'size' => 'integer',
        'cancel_requested' => 'boolean',
        'progress_percent' => 'integer',
        'processed_files' => 'integer',
        'total_files' => 'integer',
        'started_at' => 'datetime',
        'finished_at' => 'datetime',
        'canceled_at' => 'datetime',
        'deleted_at' => 'datetime',
        'restore_metadata' => 'array',
    ];

    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }

    public function logs(): HasMany
    {
        return $this->hasMany(BackupLog::class);
    }
}
