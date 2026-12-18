<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class InboxMessageAttachment extends Model
{
    protected $fillable = [
        'inbox_message_id', 'provider_key', 'external_id', 'kind', 'name',
        'mime_type', 'size', 'url', 'preview_url', 'metadata',
    ];

    protected $casts = [
        'size' => 'integer',
        'metadata' => 'array',
    ];

    public function message(): BelongsTo
    {
        return $this->belongsTo(InboxMessage::class, 'inbox_message_id');
    }
}
