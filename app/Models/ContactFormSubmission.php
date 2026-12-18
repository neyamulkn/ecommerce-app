<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class ContactFormSubmission extends Model
{
    protected $fillable = [
        'inbox_item_id',
        'form_name',
        'fields',
        'lead_handling',
        'status',
        'notes',
        'locale',
        'source_url',
        'user_agent',
        'submitted_from_ip',
        'visitor_location',
    ];

    protected $casts = [
        'fields' => 'array',
        'visitor_location' => 'array',
    ];

    public function inboxItem(): BelongsTo
    {
        return $this->belongsTo(InboxItem::class, 'inbox_item_id');
    }

    protected static function booted(): void
    {
        static::deleting(function (self $submission): void {
            $submission->inboxItem?->delete();
        });
    }
}
