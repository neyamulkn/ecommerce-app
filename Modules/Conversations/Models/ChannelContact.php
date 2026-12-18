<?php

namespace Modules\Conversations\Models;

use App\Models\Customer;
use App\Models\InboxContact;
use App\Models\User;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;
use Modules\Conversations\Models\Concerns\HasChannel;

class ChannelContact extends Model
{
    use HasChannel;

    protected $table = 'channel_contacts';

    protected $fillable = [
        'inbox_contact_id',
        'account_id',
        'channel',
        'external_id',
        'phone',
        'name',
        'display_name',
        'username',
        'email',
        'linked_user_id',
        'crm_customer_id',
        'crm_lead_id',
        'avatar_url',
        'profile_synced_at',
        'is_blocked',
        'last_message_at',
        'notes',
        'labels',
    ];

    protected $casts = [
        'is_blocked' => 'boolean',
        'last_message_at' => 'datetime',
        'profile_synced_at' => 'datetime',
        'labels' => 'array',
    ];

    public function account(): BelongsTo
    {
        return $this->belongsTo(ChannelAccount::class, 'account_id');
    }

    public function inboxContact(): BelongsTo
    {
        return $this->belongsTo(InboxContact::class, 'inbox_contact_id');
    }

    public function conversations(): HasMany
    {
        return $this->hasMany(Conversation::class, 'contact_id');
    }

    public function linkedUser(): BelongsTo
    {
        return $this->belongsTo(User::class, 'linked_user_id');
    }

    public function crmCustomer(): BelongsTo
    {
        return $this->belongsTo(Customer::class, 'crm_customer_id');
    }

    public function latestConversation(): HasOne
    {
        return $this->hasOne(Conversation::class, 'contact_id')->latestOfMany('last_message_at');
    }

    public function getResolvedNameAttribute(): string
    {
        // Messenger and Instagram contacts have no phone number, so the
        // handle and then the channel-scoped id are the fallbacks.
        return $this->display_name
            ?: ($this->name ?: ($this->username ?: ($this->phone ?: (string) $this->external_id)));
    }

    public function scopeSearch(Builder $query, ?string $term): Builder
    {
        if (! $term) {
            return $query;
        }

        return $query->where(function (Builder $q) use ($term): void {
            $q->where('name', 'like', "%{$term}%")
                ->orWhere('display_name', 'like', "%{$term}%")
                ->orWhere('username', 'like', "%{$term}%")
                ->orWhere('phone', 'like', "%{$term}%")
                ->orWhere('external_id', 'like', "%{$term}%");
        });
    }
}
