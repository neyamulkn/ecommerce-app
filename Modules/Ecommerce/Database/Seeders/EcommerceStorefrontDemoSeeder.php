<?php

namespace Modules\Ecommerce\Database\Seeders;

use App\Models\InstalledPackage;
use App\Services\CurrencyService;
use Illuminate\Database\Seeder;
use Modules\Ecommerce\Models\EcommerceCoupon;
use Modules\Ecommerce\Services\EcommerceSettingsService;

/**
 * Demo store promotions: two coupons anyone can use and free shipping from 49,
 * matching the "Free delivery on orders over $49" promo bar. Existing values are kept.
 */
class EcommerceStorefrontDemoSeeder extends Seeder
{
    public const FREE_SHIPPING_MINIMUM = 49;

    public function run(CurrencyService $currencies): void
    {
        $currency = $currencies->defaultCode();
        $coupons = [
            ['code' => 'WELCOME10', 'name' => 'Welcome 10% off', 'type' => 'percentage', 'value' => 10, 'maximum_discount' => 50],
            ['code' => 'SAVE5', 'name' => '5 off orders over 30', 'type' => 'fixed', 'value' => 5, 'minimum_purchase' => 30],
        ];

        foreach ($coupons as $coupon) {
            EcommerceCoupon::query()->firstOrCreate(
                ['code' => $coupon['code']],
                [...$coupon, 'currency' => $currency, 'applies_to' => 'all', 'customer_scope' => 'all', 'is_active' => true],
            );
        }

        $module = InstalledPackage::query()
            ->where('slug', 'ecommerce')
            ->where('status', '!=', InstalledPackage::STATUS_UNINSTALLED)
            ->first();
        if ($module && data_get($module->settings, 'checkout.free_shipping_minimum') === null) {
            $settings = (array) $module->settings;
            data_set($settings, 'checkout.free_shipping_minimum', self::FREE_SHIPPING_MINIMUM);
            $module->update(['settings' => $settings]);
            EcommerceSettingsService::forgetSharedCache();
        }
    }
}
