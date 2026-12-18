<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;

class CommunicationAccount extends Model
{
    use SoftDeletes;

    protected $fillable = [
        'workspace_key', 'label', 'channel', 'provider', 'external_id', 'settings', 'encrypted_credentials', 'is_active',
        'is_verified', 'is_default_transactional', 'is_default_marketing', 'priority', 'hourly_limit',
        'daily_limit', 'default_provider_template_id', 'health_status', 'last_tested_at', 'last_error',
        'created_by', 'updated_by',
    ];

    protected $hidden = ['encrypted_credentials'];

    protected $casts = [
        'settings' => 'array',
        'encrypted_credentials' => 'encrypted:array',
        'is_active' => 'boolean',
        'is_verified' => 'boolean',
        'is_default_transactional' => 'boolean',
        'is_default_marketing' => 'boolean',
        'priority' => 'integer',
        'hourly_limit' => 'integer',
        'daily_limit' => 'integer',
        'default_provider_template_id' => 'integer',
        'last_tested_at' => 'datetime',
    ];

    public function deliveries(): HasMany
    {
        return $this->hasMany(NotificationDelivery::class, 'communication_account_id');
    }

    public function providerTemplates(): HasMany
    {
        return $this->hasMany(CommunicationProviderTemplate::class, 'communication_account_id');
    }

    public function defaultProviderTemplate(): BelongsTo
    {
        return $this->belongsTo(CommunicationProviderTemplate::class, 'default_provider_template_id');
    }

    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }

    public function updater(): BelongsTo
    {
        return $this->belongsTo(User::class, 'updated_by');
    }
}
