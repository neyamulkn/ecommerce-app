<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

class InboxContact extends Model
{
    protected $fillable = [
        'workspace_key', 'name', 'email', 'phone', 'avatar_url',
        'locale', 'timezone', 'metadata',
    ];

    protected $casts = ['metadata' => 'array'];

    public function items(): HasMany
    {
        return $this->hasMany(InboxItem::class, 'contact_id');
    }

    public function identities(): HasMany
    {
        return $this->hasMany(InboxContactIdentity::class, 'inbox_contact_id');
    }
}
