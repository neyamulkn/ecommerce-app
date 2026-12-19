<?php

namespace Modules\MultiVendor\Services;

use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;
use Modules\Ecommerce\Models\EcommerceShippingZone;
use Modules\MultiVendor\Models\Seller;
use Modules\MultiVendor\Models\SellerShippingRate;

/** The delivery rates a seller sets for the store's zones. */
class SellerShippingRateService
{
    private const RATE_FIELDS = ['base_charge', 'included_weight', 'extra_charge', 'free_over', 'min_days', 'max_days'];

    public function __construct(private readonly SellerPortalSettings $settings) {}

    public function overview(Seller $seller): array
    {
        $rates = SellerShippingRate::query()->where('seller_id', $seller->id)->get()->keyBy('zone_id');

        return [
            'can_set_rates' => $this->settings->sellersSetShippingRates(),
            'receives_charges' => $this->settings->sellersReceiveShippingCharges(),
            'separate_parcels' => $this->settings->shippingChargeMode() !== SellerPortalSettings::SHIPPING_PER_ORDER,
            'zones' => EcommerceShippingZone::query()
                ->where('is_active', true)
                ->with('locations:id,name')
                ->orderBy('sort_order')
                ->orderBy('id')
                ->get()
                ->map(fn (EcommerceShippingZone $zone): array => [
                    'id' => $zone->id,
                    'name' => $zone->name,
                    'areas' => $zone->locations->pluck('name')->sort()->values(),
                    'is_fallback' => $zone->is_fallback,
                    'store_rate' => $zone->only(self::RATE_FIELDS),
                    'own_rate' => $rates->get($zone->id)?->only(self::RATE_FIELDS),
                ]),
        ];
    }

    /** @param array<int, array{zone_id: int, use_store_rate: bool}> $rows */
    public function save(Seller $seller, array $rows): array
    {
        if (! $this->settings->sellersSetShippingRates()) {
            throw ValidationException::withMessages(['rates' => 'Delivery rates are managed by the marketplace.']);
        }

        DB::transaction(function () use ($seller, $rows): void {
            foreach ($rows as $row) {
                $key = ['seller_id' => $seller->id, 'zone_id' => $row['zone_id']];
                $row['use_store_rate']
                    ? SellerShippingRate::query()->where($key)->delete()
                    : SellerShippingRate::query()->updateOrCreate(
                        $key,
                        array_replace(array_fill_keys(['free_over', 'min_days', 'max_days'], null), array_intersect_key($row, array_flip(self::RATE_FIELDS))),
                    );
            }
        });

        return $this->overview($seller);
    }
}
