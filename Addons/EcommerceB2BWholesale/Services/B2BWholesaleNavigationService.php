<?php

namespace Addons\EcommerceB2BWholesale\Services;

use App\Models\Module;
use App\Services\CacheManagementService;

class B2BWholesaleNavigationService
{
    public function sync(array $settings): void
    {
        $visibility = [
            'ecommerce-b2b-wholesale-applications' => (bool) data_get($settings, 'applications.enabled', true),
            'ecommerce-b2b-wholesale-pricing' => (bool) data_get($settings, 'pricing.bulk_rules_enabled', true),
        ];

        foreach ($visibility as $slug => $visible) {
            Module::query()->where('slug', $slug)->update([
                'is_active' => $visible,
                'show_in_sidebar' => $visible,
            ]);
        }

        CacheManagementService::refreshSidebarAccessCache();
    }
}
