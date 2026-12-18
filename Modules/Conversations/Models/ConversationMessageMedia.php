<?php

namespace Modules\Conversations\Models;

use App\Models\InboxMessageAttachment;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Facades\Storage;

class ConversationMessageMedia extends Model
{
    protected $table = 'conversation_message_media';

    protected $fillable = [
        'inbox_attachment_id',
        'message_id',
        'meta_media_id',
        'disk',
        'file_path',
        'file_name',
        'mime_type',
        'size',
        'caption',
    ];

    protected $casts = [
        'size' => 'integer',
    ];

    public function message(): BelongsTo
    {
        return $this->belongsTo(ConversationMessage::class, 'message_id');
    }

    public function inboxAttachment(): BelongsTo
    {
        return $this->belongsTo(InboxMessageAttachment::class, 'inbox_attachment_id');
    }

    public function getUrlAttribute(): ?string
    {
        if (! $this->file_path) {
            return null;
        }

        return Storage::disk($this->disk)->url($this->file_path);
    }
}
