<?php

namespace Modules\Conversations\Models;

use Modules\Conversations\Models\Concerns\HasChannel;
use App\Models\User;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;

class Conversation extends Model
{
    use HasChannel;

    protected $table = 'conversations';

    protected $fillable = [
        'inbox_item_id',
        'account_id',
        'channel',
        'thread_owner_app_id',
        'contact_id',
        'status',
        'priority',
        'assigned_to',
        'assigned_team_id',
        'assigned_by',
        'assigned_at',
        'last_message_at',
        'last_message_preview',
        'unread_count',
        'is_within_24h_window',
        'window_expires_at',
        'labels',
    ];

    protected $casts = [
        'assigned_at' => 'datetime',
        'last_message_at' => 'datetime',
        'window_expires_at' => 'datetime',
        'is_within_24h_window' => 'boolean',
        'unread_count' => 'integer',
        'labels' => 'array',
    ];

    public function account(): BelongsTo
    {
        return $this->belongsTo(ChannelAccount::class, 'account_id');
    }

    public function contact(): BelongsTo
    {
        return $this->belongsTo(ChannelContact::class, 'contact_id');
    }

    public function assignee(): BelongsTo
    {
        return $this->belongsTo(User::class, 'assigned_to');
    }

    public function assignedTeam(): BelongsTo
    {
        return $this->belongsTo(ConversationTeam::class, 'assigned_team_id');
    }

    public function assignedBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'assigned_by');
    }

    public function messages(): HasMany
    {
        return $this->hasMany(ConversationMessage::class, 'conversation_id')->orderBy('created_at');
    }

    public function latestMessage(): HasOne
    {
        return $this->hasOne(ConversationMessage::class, 'conversation_id')->latestOfMany();
    }

    public function latestInboundMessage(): HasOne
    {
        return $this->hasOne(ConversationMessage::class, 'conversation_id')
            ->ofMany(['id' => 'max'], fn ($query) => $query->where('direction', 'inbound'));
    }

    public function latestStaffMessage(): HasOne
    {
        return $this->hasOne(ConversationMessage::class, 'conversation_id')
            ->ofMany(['id' => 'max'], fn ($query) => $query->where('direction', 'outbound')->whereNotNull('sent_by'));
    }

    public function notes(): HasMany
    {
        return $this->hasMany(ConversationNote::class, 'conversation_id')->latest();
    }

    public function assignmentHistory(): HasMany
    {
        return $this->hasMany(ConversationAssignmentHistory::class, 'conversation_id')->latest();
    }

    public function scopeOpen(Builder $query): Builder
    {
        return $query->whereIn('status', ['open', 'pending']);
    }

    public function scopeUnassigned(Builder $query): Builder
    {
        return $query->whereNull('assigned_to')->whereNull('assigned_team_id');
    }

    public function scopeAssignedTo(Builder $query, int $userId): Builder
    {
        return $query->where('assigned_to', $userId);
    }

    public function scopeForAccount(Builder $query, int $accountId): Builder
    {
        return $query->where('account_id', $accountId);
    }

    public function canSendFreeform(): bool
    {
        return $this->is_within_24h_window
            && $this->window_expires_at !== null
            && $this->window_expires_at->isFuture();
    }
}
