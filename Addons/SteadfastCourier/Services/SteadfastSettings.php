<?php

namespace Addons\SteadfastCourier\Services;

use App\Services\Addons\EncryptedAddonSettings;
use Illuminate\Support\Str;

/** The shop's Steadfast keys. */
class SteadfastSettings extends EncryptedAddonSettings
{
    public const SLUG = 'steadfast-courier';

    public function apiKey(): string
    {
        return $this->value('api_key');
    }

    public function secretKey(): string
    {
        return $this->value('secret_key');
    }

    /** The "Auth token" typed on Steadfast's webhook page; it signs what they send. */
    public function webhookToken(): string
    {
        return $this->value('webhook_token');
    }

    public function complete(): bool
    {
        return $this->apiKey() !== '' && $this->secretKey() !== '';
    }

    public function saveKeys(string $apiKey, string $secretKey): void
    {
        $this->save([
            'api_key' => $apiKey,
            'secret_key' => $secretKey,
            'webhook_token' => $this->webhookToken() ?: Str::random(40),
        ]);
    }

    protected function slug(): string
    {
        return self::SLUG;
    }
}
