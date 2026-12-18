<?php

namespace Modules\Conversations\Models;

use Modules\Conversations\Models\Concerns\HasChannel;
use App\Models\User;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class ConversationMessage extends Model
{
    use HasChannel;

    protected $table = 'conversation_messages';

    protected $fillable = [
        'inbox_message_id',
        'conversation_id',
        'reply_to_message_id',
        'account_id',
        'channel',
        'direction',
        'external_message_id',
        'source_comment_id',
        'type',
        'body',
        'reaction',
        'reacted_at',
        'template_name',
        'template_payload',
        'status',
        'error_message',
        'sent_by',
        'sent_at',
        'delivered_at',
        'read_at',
        'failed_at',
        'raw_payload',
    ];

    protected $casts = [
        'template_payload' => 'array',
        'raw_payload' => 'array',
        'reacted_at' => 'datetime',
        'sent_at' => 'datetime',
        'delivered_at' => 'datetime',
        'read_at' => 'datetime',
        'failed_at' => 'datetime',
    ];

    public function conversation(): BelongsTo
    {
        return $this->belongsTo(Conversation::class, 'conversation_id');
    }

    public function account(): BelongsTo
    {
        return $this->belongsTo(ChannelAccount::class, 'account_id');
    }

    public function sender(): BelongsTo
    {
        return $this->belongsTo(User::class, 'sent_by');
    }

    public function media(): HasMany
    {
        return $this->hasMany(ConversationMessageMedia::class, 'message_id');
    }

    public function replyTo(): BelongsTo
    {
        return $this->belongsTo(self::class, 'reply_to_message_id');
    }

    public function isOutbound(): bool
    {
        return $this->direction === 'outbound';
    }
}
