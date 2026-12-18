<?php

namespace Modules\SupportTickets\Models;

use App\Models\InboxMessageAttachment;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class SupportTicketAttachment extends Model
{
    protected $table = 'support_ticket_attachments';

    protected $fillable = [
        'inbox_attachment_id',
        'ticket_id', 'reply_id', 'file_name', 'file_path',
        'file_type', 'file_size', 'uploaded_by',
    ];

    public function ticket(): BelongsTo
    {
        return $this->belongsTo(SupportTicket::class, 'ticket_id');
    }

    public function reply(): BelongsTo
    {
        return $this->belongsTo(SupportTicketReply::class, 'reply_id');
    }

    public function inboxAttachment(): BelongsTo
    {
        return $this->belongsTo(InboxMessageAttachment::class, 'inbox_attachment_id');
    }
}
