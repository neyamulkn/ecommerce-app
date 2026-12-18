<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class InboxMessageDelivery extends Model
{
    protected $fillable = [
        'inbox_message_id', 'inbox_item_source_id', 'workspace_key',
        'provider_key', 'channel', 'status', 'external_id', 'attempts',
        'error_message', 'last_attempt_at', 'sent_at', 'delivered_at',
        'seen_at', 'metadata',
    ];

    protected $casts = [
        'attempts' => 'integer',
        'last_attempt_at' => 'datetime',
        'sent_at' => 'datetime',
        'delivered_at' => 'datetime',
        'seen_at' => 'datetime',
        'metadata' => 'array',
    ];

    public function message(): BelongsTo
    {
        return $this->belongsTo(InboxMessage::class, 'inbox_message_id');
    }

    public function source(): BelongsTo
    {
        return $this->belongsTo(InboxItemSource::class, 'inbox_item_source_id');
    }
}
