<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;

class InboxMessage extends Model
{
    use SoftDeletes;

    protected $fillable = [
        'inbox_item_id', 'inbox_item_source_id', 'reply_to_id', 'workspace_key',
        'direction', 'visibility', 'sender_type', 'sender_id', 'sender_name',
        'message_type', 'body', 'status', 'external_message_id', 'sent_at',
        'delivered_at', 'seen_at', 'failed_at', 'edited_at', 'metadata',
    ];

    protected $casts = [
        'sent_at' => 'datetime',
        'delivered_at' => 'datetime',
        'seen_at' => 'datetime',
        'failed_at' => 'datetime',
        'edited_at' => 'datetime',
        'metadata' => 'array',
    ];

    public function item(): BelongsTo
    {
        return $this->belongsTo(InboxItem::class, 'inbox_item_id');
    }

    public function source(): BelongsTo
    {
        return $this->belongsTo(InboxItemSource::class, 'inbox_item_source_id');
    }

    public function replyTo(): BelongsTo
    {
        return $this->belongsTo(self::class, 'reply_to_id');
    }

    public function attachments(): HasMany
    {
        return $this->hasMany(InboxMessageAttachment::class, 'inbox_message_id');
    }

    public function deliveries(): HasMany
    {
        return $this->hasMany(InboxMessageDelivery::class, 'inbox_message_id');
    }
}
