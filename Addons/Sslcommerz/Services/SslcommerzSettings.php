<?php

namespace Addons\Sslcommerz\Services;

use App\Services\Addons\EncryptedAddonSettings;

/** The shop's SSLCommerz store. */
class SslcommerzSettings extends EncryptedAddonSettings
{
    public const SLUG = 'sslcommerz';

    public function storeId(): string
    {
        return $this->value('store_id');
    }

    public function storePassword(): string
    {
        return $this->value('store_password');
    }

    /** Sandbox: pretend payments with test cards. */
    public function testMode(): bool
    {
        return $this->value('mode') !== 'live';
    }

    public function complete(): bool
    {
        return $this->storeId() !== '' && $this->storePassword() !== '';
    }

    public function saveStore(string $storeId, string $storePassword, bool $testMode): void
    {
        $this->save([
            'store_id' => $storeId,
            'store_password' => $storePassword,
            'mode' => $testMode ? 'sandbox' : 'live',
        ]);
    }

    protected function slug(): string
    {
        return self::SLUG;
    }
}
