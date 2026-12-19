<?php

namespace Addons\SteadfastCourier\Services;

use App\Models\InstalledPackage;
use Illuminate\Contracts\Encryption\DecryptException;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Str;

/** The shop's Steadfast keys, encrypted in the add-on's own settings. */
class SteadfastSettings
{
    public const SLUG = 'steadfast-courier';

    /** @var array<string, string>|null */
    private ?array $values = null;

    public function apiKey(): string
    {
        return $this->values()['api_key'] ?? '';
    }

    public function secretKey(): string
    {
        return $this->values()['secret_key'] ?? '';
    }

    /** The "Auth token" typed on Steadfast's webhook page; it signs what they send. */
    public function webhookToken(): string
    {
        return $this->values()['webhook_token'] ?? '';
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

    public function clear(): void
    {
        $this->save([]);
    }

    private function save(array $values): void
    {
        $this->package()->update(['settings' => array_map(Crypt::encryptString(...), $values)]);
        $this->values = $values;
    }

    /** @return array<string, string> */
    private function values(): array
    {
        return $this->values ??= collect($this->package(false)?->settings ?? [])
            ->map(function (mixed $value): string {
                try {
                    return Crypt::decryptString((string) $value);
                } catch (DecryptException) {
                    // Saved with another APP_KEY: the keys have to be typed again.
                    return '';
                }
            })->all();
    }

    private function package(bool $required = true): ?InstalledPackage
    {
        $query = InstalledPackage::query()->addons()->where('slug', self::SLUG);

        return $required ? $query->firstOrFail() : $query->first();
    }
}
