<?php

namespace Modules\Ecommerce\Database\Seeders;

use App\Models\Location;
use Database\Seeders\AreaSeeder;
use Illuminate\Database\Seeder;
use Modules\Ecommerce\Models\EcommerceShippingZone;
use Modules\Ecommerce\Services\EcommerceShippingAdminService;
use Modules\Ecommerce\Services\EcommerceShippingZoneService;

/** Starter delivery zones for a Bangladesh store. Does nothing once the store has zones of its own. */
class ShippingZoneDemoSeeder extends Seeder
{
    public function run(EcommerceShippingZoneService $zones, EcommerceShippingAdminService $admin): void
    {
        $this->call(AreaSeeder::class);
        if (EcommerceShippingZone::query()->exists()) {
            return;
        }

        $ids = fn (string ...$slugs): array => Location::query()->whereIn('slug', $slugs)->pluck('id')->all();
        $country = Location::query()->where('type', Location::TYPE_COUNTRY)->where('country_code', 'BD')->first();
        if (! $country) {
            return;
        }
        $slug = $country->slug;

        $rows = [
            ['Inside Dhaka', 1.99, 0.49, 1, 2, $ids("{$slug}-dhaka-dhaka-city")],
            ['Around Dhaka', 2.99, 0.79, 2, 3, $ids("{$slug}-dhaka", "{$slug}-gazipur", "{$slug}-narayanganj", "{$slug}-munshiganj", "{$slug}-manikganj", "{$slug}-narsingdi")],
            ['Outside Dhaka', 3.99, 0.99, 3, 5, [$country->id]],
            ['International', 24.99, 9.99, 7, 14, []],
        ];
        foreach ($rows as $index => [$name, $base, $extra, $minDays, $maxDays, $locationIds]) {
            $zones->save(new EcommerceShippingZone, [
                'name' => $name,
                'base_charge' => $base,
                'included_weight' => 1,
                'extra_charge' => $extra,
                'min_days' => $minDays,
                'max_days' => $maxDays,
                'is_fallback' => $locationIds === [],
                'is_active' => true,
                'sort_order' => $index + 1,
                'location_ids' => $locationIds,
            ]);
        }
        $admin->useZonesForFixedProducts();
    }
}
