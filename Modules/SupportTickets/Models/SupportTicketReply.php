<?php

namespace Modules\SupportTickets\Models;

use App\Models\User;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;

class SupportTicketReply extends Model
{
    use SoftDeletes;

    protected $table = 'support_ticket_replies';

    protected $fillable = [
        'inbox_message_id', 'ticket_id', 'message', 'type', 'is_internal',
        'author_id', 'author_name', 'author_email', 'author_type',
    ];

    protected $casts = [
        'is_internal' => 'boolean',

    ];

    public function ticket(): BelongsTo
    {
        return $this->belongsTo(SupportTicket::class, 'ticket_id');
    }

    public function author(): BelongsTo
    {
        return $this->belongsTo(User::class, 'author_id');
    }

    public function attachments(): HasMany
    {
        return $this->hasMany(SupportTicketAttachment::class, 'reply_id');
    }
}
