<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class NotificationUser extends Model
{
    protected $fillable = [
        'notification_id',
        'user_id',
        'panel',
        'seen_at',
        'read_at',
    ];

    protected $casts = [
        'seen_at' => 'datetime',
        'read_at' => 'datetime',
    ];

    protected $appends = [
        'is_seen',
        'is_read',
    ];

    public function notification(): BelongsTo
    {
        return $this->belongsTo(Notification::class);
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function getIsSeenAttribute(): bool
    {
        return !is_null($this->seen_at);
    }

    public function getIsReadAttribute(): bool
    {
        return !is_null($this->read_at);
    }
}
