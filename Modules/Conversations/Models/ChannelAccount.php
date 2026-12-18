<?php

namespace Modules\Conversations\Models;

use App\Models\CommunicationAccount;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Carbon;
use Modules\Conversations\Models\Concerns\HasChannel;

/**
 * Conversations-specific view of the Core communication account.
 *
 * This model intentionally uses the Core table. The aliases below keep the
 * channel drivers expressive without creating a second account source.
 */
class ChannelAccount extends CommunicationAccount
{
    use HasChannel;

    protected static function booted(): void
    {
        static::creating(function (self $account): void {
            if (blank($account->provider)) {
                $account->provider = in_array($account->channel, ['whatsapp', 'messenger', 'instagram'], true)
                    ? 'meta_cloud'
                    : $account->channel;
            }
        });
    }

    protected $table = 'communication_accounts';

    protected $attributes = [
        'workspace_key' => 'default',
        'channel' => 'whatsapp',
        'provider' => 'meta_cloud',
    ];

    protected $fillable = [
        'workspace_key',
        'label',
        'channel',
        'provider',
        'external_id',
        'waba_id',
        'display_phone_number',
        'access_token',
        'app_id',
        'app_secret',
        'webhook_verify_token',
        'api_version',
        'profile_config',
        'profile_pushed_at',
        'is_default',
        'status',
        'webhook_status',
        'last_verified_at',
        'webhook_verified_at',
        'last_error',
        'webhook_last_error',
        'created_by',
        'updated_by',
    ];

    protected $appends = [
        'waba_id',
        'display_phone_number',
        'app_id',
        'webhook_verify_token',
        'api_version',
        'profile_config',
        'profile_pushed_at',
        'is_default',
        'status',
        'webhook_status',
        'last_verified_at',
        'webhook_verified_at',
        'webhook_last_error',
    ];

    public function contacts(): HasMany
    {
        return $this->hasMany(ChannelContact::class, 'account_id');
    }

    public function conversations(): HasMany
    {
        return $this->hasMany(Conversation::class, 'account_id');
    }

    public function messages(): HasMany
    {
        return $this->hasMany(ConversationMessage::class, 'account_id');
    }

    public function scopeActive(Builder $query): Builder
    {
        return $query->where('is_active', true)
            ->where('is_verified', true)
            ->where('health_status', 'healthy');
    }

    public function scopeDefault(Builder $query): Builder
    {
        return $query->where('is_default_transactional', true);
    }

    public function getAccessTokenAttribute(): ?string
    {
        return $this->credential('access_token');
    }

    public function setAccessTokenAttribute(?string $value): void
    {
        $this->setCredential('access_token', $value);
    }

    public function getAppSecretAttribute(): ?string
    {
        return $this->credential('app_secret');
    }

    public function setAppSecretAttribute(?string $value): void
    {
        $this->setCredential('app_secret', $value);
    }

    public function getIsDefaultAttribute(): bool
    {
        return (bool) $this->is_default_transactional;
    }

    public function setIsDefaultAttribute(bool $value): void
    {
        $this->is_default_transactional = $value;
    }

    public function getStatusAttribute(): string
    {
        return match (true) {
            $this->health_status === 'failed' => 'invalid_token',
            $this->is_active && $this->is_verified && $this->health_status === 'healthy' => 'active',
            default => 'inactive',
        };
    }

    public function setStatusAttribute(string $value): void
    {
        $this->is_active = true;
        $this->is_verified = $value === 'active';
        $this->health_status = match ($value) {
            'active' => 'healthy',
            'invalid_token' => 'failed',
            default => 'untested',
        };
    }

    public function getLastVerifiedAtAttribute(): ?Carbon
    {
        return $this->last_tested_at;
    }

    public function setLastVerifiedAtAttribute(mixed $value): void
    {
        $this->last_tested_at = $value;
    }

    public function getWabaIdAttribute(): ?string
    {
        return $this->setting('business_account_id');
    }

    public function setWabaIdAttribute(?string $value): void
    {
        $this->setSetting('business_account_id', $value);
    }

    public function getDisplayPhoneNumberAttribute(): ?string
    {
        return $this->setting('display_phone_number');
    }

    public function setDisplayPhoneNumberAttribute(?string $value): void
    {
        $this->setSetting('display_phone_number', $value);
    }

    public function getAppIdAttribute(): ?string
    {
        return $this->setting('app_id');
    }

    public function setAppIdAttribute(?string $value): void
    {
        $this->setSetting('app_id', $value);
    }

    public function getWebhookVerifyTokenAttribute(): ?string
    {
        return $this->setting('webhook_verify_token');
    }

    public function setWebhookVerifyTokenAttribute(?string $value): void
    {
        $this->setSetting('webhook_verify_token', $value);
    }

    public function getApiVersionAttribute(): string
    {
        return $this->setting('api_version')
            ?: (string) config('services.meta.graph_api_version', 'v23.0');
    }

    public function setApiVersionAttribute(?string $value): void
    {
        $this->setSetting('api_version', filled($value) ? trim($value) : null);
    }

    public function getProfileConfigAttribute(): ?array
    {
        return $this->setting('profile_config');
    }

    public function setProfileConfigAttribute(?array $value): void
    {
        $this->setSetting('profile_config', $value);
    }

    public function getProfilePushedAtAttribute(): ?Carbon
    {
        return $this->dateSetting('profile_pushed_at');
    }

    public function setProfilePushedAtAttribute(mixed $value): void
    {
        $this->setSetting('profile_pushed_at', $this->dateValue($value));
    }

    public function getWebhookStatusAttribute(): string
    {
        return $this->setting('webhook_status') ?: 'unverified';
    }

    public function setWebhookStatusAttribute(?string $value): void
    {
        $this->setSetting('webhook_status', $value ?: 'unverified');
    }

    public function getWebhookVerifiedAtAttribute(): ?Carbon
    {
        return $this->dateSetting('webhook_verified_at');
    }

    public function setWebhookVerifiedAtAttribute(mixed $value): void
    {
        $this->setSetting('webhook_verified_at', $this->dateValue($value));
    }

    public function getWebhookLastErrorAttribute(): ?string
    {
        return $this->setting('webhook_last_error');
    }

    public function setWebhookLastErrorAttribute(?string $value): void
    {
        $this->setSetting('webhook_last_error', $value);
    }

    private function setting(string $key): mixed
    {
        return data_get($this->settings ?? [], $key);
    }

    private function setSetting(string $key, mixed $value): void
    {
        $settings = $this->settings ?? [];
        data_set($settings, $key, $value);
        $this->settings = $settings;
    }

    private function credential(string $key): ?string
    {
        $value = data_get($this->encrypted_credentials ?? [], $key);

        return filled($value) ? (string) $value : null;
    }

    private function setCredential(string $key, ?string $value): void
    {
        if ($value === null || $value === '') {
            return;
        }

        $credentials = $this->encrypted_credentials ?? [];
        data_set($credentials, $key, $value);
        $this->encrypted_credentials = $credentials;
    }

    private function dateSetting(string $key): ?Carbon
    {
        $value = $this->setting($key);

        return filled($value) ? Carbon::parse($value) : null;
    }

    private function dateValue(mixed $value): ?string
    {
        return filled($value) ? Carbon::parse($value)->toIso8601String() : null;
    }
}
