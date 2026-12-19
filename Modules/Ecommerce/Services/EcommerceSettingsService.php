<?php

namespace Modules\Ecommerce\Services;

use App\Models\InstalledPackage;
use App\Models\PaymentMethod;
use App\Services\Payment\PaymentGateways;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Cache;

class EcommerceSettingsService
{
    private const CACHE_KEY = 'ecommerce:settings:v4';

    private ?array $settings = null;

    private ?Collection $paymentMethods = null;

    public function all(): array
    {
        if ($this->settings !== null) {
            return $this->settings;
        }

        return $this->settings = Cache::rememberForever(self::CACHE_KEY, function (): array {
            $stored = InstalledPackage::query()
                ->where('slug', 'ecommerce')
                ->where('status', '!=', InstalledPackage::STATUS_UNINSTALLED)
                ->value('settings');
            $defaults = require base_path('Modules/Ecommerce/Config/settings.php');

            $settings = array_replace_recursive(
                $defaults,
                is_array($stored) ? array_intersect_key($stored, $defaults) : [],
            );
            unset($settings['checkout']['payment_methods']);

            return $settings;
        });
    }

    public function value(string $key, mixed $default = null): mixed
    {
        return data_get($this->all(), $key, $default);
    }

    public function checkoutPaymentMethods(): Collection
    {
        return $this->paymentMethods ??= PaymentMethod::query()
            ->where('is_active', true)
            ->where('is_checkout_enabled', true)
            ->whereIn('direction', ['receive', 'both'])
            ->orderBy('sort_order')
            ->get(['id', 'key', 'name', 'logo', 'configuration'])
            // A gateway that is removed or has no keys must not be offered.
            ->filter(fn (PaymentMethod $method): bool => data_get($method->configuration, 'type') !== PaymentGateways::METHOD_TYPE
                || app(PaymentGateways::class)->ready($method->key) !== null)
            ->values();
    }

    /** Drops what this request already read, after the settings were saved. */
    public function refresh(): void
    {
        $this->settings = null;
    }

    public static function forgetSharedCache(): void
    {
        Cache::forget(self::CACHE_KEY);
    }
}
