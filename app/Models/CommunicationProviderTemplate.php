<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class CommunicationProviderTemplate extends Model
{
    protected $fillable = [
        'workspace_key',
        'communication_account_id',
        'channel',
        'provider',
        'name',
        'category',
        'language',
        'parameter_format',
        'status',
        'rejection_reason',
        'external_template_id',
        'body',
        'variables',
        'components',
        'metadata',
        'last_synced_at',
        'is_quick_reply',
        'shortcut',
    ];

    protected $casts = [
        'variables' => 'array',
        'components' => 'array',
        'metadata' => 'array',
        'last_synced_at' => 'datetime',
        'is_quick_reply' => 'boolean',
    ];

    public function account(): BelongsTo
    {
        return $this->belongsTo(CommunicationAccount::class, 'communication_account_id');
    }

    public function scopeApproved(Builder $query): Builder
    {
        return $query->where('is_quick_reply', false)->where('status', 'approved');
    }

    public function scopeQuickReplies(Builder $query): Builder
    {
        return $query->where('is_quick_reply', true);
    }
}
