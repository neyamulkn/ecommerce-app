<?php

namespace Modules\Ecommerce\Services;

use App\Models\InstalledPackage;
use App\Models\Location;
use Illuminate\Support\Arr;
use Modules\Ecommerce\Http\Resources\EcommerceShippingZoneResource;
use Modules\Ecommerce\Models\EcommerceProduct;
use Modules\Ecommerce\Models\EcommerceShippingZone;

/** What the admin Shipping page shows and changes besides single zones. */
class EcommerceShippingAdminService
{
    public function __construct(private readonly EcommerceSettingsService $settings) {}

    public function overview(): array
    {
        $physical = EcommerceProduct::query()->where('product_type', 'physical')->where('product_structure', '!=', 'bundle');
        $byType = (clone $physical)->selectRaw('shipping_type, COUNT(*) as total')->groupBy('shipping_type')->pluck('total', 'shipping_type');
        $zoned = fn () => (clone $physical)->whereIn('shipping_type', ['zone', 'calculated']);

        return [
            'zones' => EcommerceShippingZoneResource::collection(
                EcommerceShippingZone::query()
                    ->with('locations:id,name,type,parent_id')
                    ->orderBy('sort_order')
                    ->orderBy('id')
                    ->get(),
            ),
            'areas' => $this->areas(),
            'options' => [
                ...$this->settings->value('shipping'),
                'free_shipping_minimum' => $this->settings->value('checkout.free_shipping_minimum'),
            ],
            'products' => [
                'zone' => (int) $byType->get('zone', 0) + (int) $byType->get('calculated', 0),
                'fixed' => (int) $byType->get('flat', 0),
                'free' => (int) $byType->get('free', 0),
                'without_weight' => $zoned()
                    ->where(fn ($query) => $query->whereNull('weight')->orWhere('weight', 0))
                    ->where(fn ($query) => $query->whereNull('package_weight')->orWhere('package_weight', 0))
                    ->count(),
            ],
        ];
    }

    public function updateOptions(array $data): void
    {
        $settings = array_replace_recursive($this->settings->all(), [
            'shipping' => Arr::except($data, 'free_shipping_minimum'),
            'checkout' => ['free_shipping_minimum' => $data['free_shipping_minimum'] ?? null],
        ]);
        InstalledPackage::query()
            ->where('slug', 'ecommerce')
            ->where('status', '!=', InstalledPackage::STATUS_UNINSTALLED)
            ->firstOrFail()
            ->update(['settings' => $settings]);
        $this->settings->refresh();
    }

    /** Products with their own fixed charge switch to the zone rates; free products stay free. */
    public function useZonesForFixedProducts(): int
    {
        return EcommerceProduct::query()
            ->where('product_type', 'physical')
            ->where('product_structure', '!=', 'bundle')
            ->where('shipping_type', 'flat')
            ->update(['shipping_type' => 'zone']);
    }

    /** Every country, and the areas saved under each, for the zone form. */
    private function areas(): array
    {
        return Location::query()
            ->where('status', true)
            ->orderBy('name')
            ->get(['id', 'parent_id', 'type', 'name'])
            ->toArray();
    }
}
