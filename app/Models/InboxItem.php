<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;

class InboxItem extends Model
{
    use SoftDeletes;

    protected $fillable = [
        'workspace_key', 'contact_id', 'item_type', 'subject', 'status',
        'priority', 'last_message_preview', 'unread_count', 'last_message_id',
        'assigned_to', 'created_by', 'opened_at', 'last_activity_at',
        'resolved_at', 'metadata',
    ];

    protected $casts = [
        'unread_count' => 'integer',
        'opened_at' => 'datetime',
        'last_activity_at' => 'datetime',
        'resolved_at' => 'datetime',
        'metadata' => 'array',
    ];

    public function scopeForWorkspace(Builder $query, string $workspaceKey): Builder
    {
        return $query->where('workspace_key', $workspaceKey);
    }

    public function contact(): BelongsTo
    {
        return $this->belongsTo(InboxContact::class, 'contact_id');
    }

    public function sources(): HasMany
    {
        return $this->hasMany(InboxItemSource::class, 'inbox_item_id');
    }

    public function messages(): HasMany
    {
        return $this->hasMany(InboxMessage::class, 'inbox_item_id');
    }

    public function assignee(): BelongsTo
    {
        return $this->belongsTo(User::class, 'assigned_to');
    }

    public function assignees(): BelongsToMany
    {
        return $this->belongsToMany(User::class, 'inbox_item_assignees', 'inbox_item_id', 'user_id')
            ->withPivot('assigned_by')
            ->withTimestamps();
    }
}
