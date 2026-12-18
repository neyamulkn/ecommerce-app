<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class InboxContactIdentity extends Model
{
    protected $fillable = [
        'inbox_contact_id',
        'workspace_key',
        'provider_key',
        'identity_type',
        'identity_value',
        'verified_at',
        'metadata',
    ];

    protected $casts = [
        'verified_at' => 'datetime',
        'metadata' => 'array',
    ];

    public function contact(): BelongsTo
    {
        return $this->belongsTo(InboxContact::class, 'inbox_contact_id');
    }
}
