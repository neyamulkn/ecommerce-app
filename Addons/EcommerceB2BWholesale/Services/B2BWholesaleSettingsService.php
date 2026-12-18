<?php

namespace Addons\EcommerceB2BWholesale\Services;

use App\Models\InstalledPackage;

class B2BWholesaleSettingsService
{
    private ?array $settings = null;

    public function all(): array
    {
        if ($this->settings !== null) {
            return $this->settings;
        }

        $stored = InstalledPackage::query()
            ->where('slug', 'ecommerce-b2b-wholesale')
            ->where('status', '!=', InstalledPackage::STATUS_UNINSTALLED)
            ->value('settings');

        return $this->settings = array_replace_recursive(
            $this->defaults(),
            is_array($stored) ? array_intersect_key($stored, $this->defaults()) : [],
        );
    }

    public function defaults(): array
    {
        return require base_path('Addons/EcommerceB2BWholesale/Config/settings.php');
    }

    public function value(string $key, mixed $default = null): mixed
    {
        return data_get($this->all(), $key, $default);
    }

    public function replace(array $settings): array
    {
        $addon = InstalledPackage::query()
            ->where('slug', 'ecommerce-b2b-wholesale')
            ->where('status', '!=', InstalledPackage::STATUS_UNINSTALLED)
            ->firstOrFail();
        $merged = array_replace_recursive($this->defaults(), $settings);
        $addon->update(['settings' => $merged]);
        $this->settings = $merged;

        return $merged;
    }
}
