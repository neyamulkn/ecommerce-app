<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class InboxItemSource extends Model
{
    protected $fillable = [
        'inbox_item_id', 'workspace_key', 'provider_key', 'source_type',
        'source_id', 'channel', 'external_id', 'is_primary', 'can_reply', 'metadata',
    ];

    protected $casts = [
        'is_primary' => 'boolean',
        'can_reply' => 'boolean',
        'metadata' => 'array',
    ];

    public function item(): BelongsTo
    {
        return $this->belongsTo(InboxItem::class, 'inbox_item_id');
    }

    public function messages(): HasMany
    {
        return $this->hasMany(InboxMessage::class, 'inbox_item_source_id');
    }
}
