<?php

namespace Modules\Ecommerce\Services;

use Illuminate\Support\Collection;
use Modules\Ecommerce\Contracts\SellerShippingPolicy;
use Modules\Ecommerce\Data\ShippingRate;
use Modules\Ecommerce\Models\EcommerceProduct;
use Modules\Ecommerce\Models\EcommerceProductVariant;
use Modules\Ecommerce\Support\OrderShipping;

/**
 * Delivery charge of a set of products.
 *
 * Free products cost nothing, fixed-charge products cost their own amount, and the rest of each parcel is priced by
 * the zone of the delivery area and the parcel's weight. Without any zone, every product uses its own amount.
 */
class EcommerceShippingCalculator
{
    public const STATUS_READY = 'ready';

    /** Priced by area, but the area is not known or no zone delivers there. */
    public const STATUS_NEEDS_AREA = 'needs_area';

    public function __construct(
        private readonly EcommerceShippingZoneService $zones,
        private readonly EcommerceSettingsService $settings,
        private readonly SellerShippingPolicy $sellers,
    ) {}

    /**
     * @param  Collection<int, array{id: int|string, product: EcommerceProduct, variant: ?EcommerceProductVariant, quantity: int, line_total: float|string}>  $lines
     * @return array{status: string, total: float, charges: array<int|string, array{total: float, fixed: float}>, parcels: array<int, array<string, mixed>>, zone: ?string, separate_parcels: bool, min_days: ?int, max_days: ?int}
     */
    public function quote(Collection $lines, ?int $locationId): array
    {
        $separate = $this->sellers->separateParcels();
        $hasZones = $this->zones->enabled();
        $prepared = $lines
            ->filter(fn (array $line): bool => $line['product']->product_type === 'physical')
            ->map(fn (array $line): array => [...$line, ...$this->measure($line, $hasZones)])
            ->values();
        $usesZone = $prepared->contains('by_zone', true);
        $zone = $hasZones && $locationId ? $this->zones->zoneFor($locationId) : null;
        $needsArea = $usesZone && ! $zone;
        // Until the area is known, the first zone stands in so free-delivery coupons can still be checked.
        $pricingZone = $needsArea ? $this->zones->active()[0] : $zone;

        $groups = $prepared->groupBy(fn (array $line): int => $separate ? (int) $line['product']->seller_id : 0);
        $sellerIds = $groups->keys()->map(fn ($id): int => (int) $id)->filter()->values()->all();
        $sellerRates = $separate && $usesZone && $sellerIds !== []
            ? $this->sellers->rates((int) $pricingZone['id'], $sellerIds)
            : [];
        $names = $separate && $sellerIds !== [] ? $this->sellers->sellerNames($sellerIds) : [];

        $charges = [];
        $parcels = $groups->map(function (Collection $parcel, int|string $sellerId) use ($pricingZone, $sellerRates, $names, &$charges): array {
            $sellerId = (int) $sellerId;
            $rate = $sellerRates[$sellerId] ?? ($pricingZone ? ShippingRate::fromRow($pricingZone) : null);
            $byZone = $parcel->where('by_zone', true);
            $weight = round($byZone->sum('weight'), 3);
            $subtotal = round($parcel->sum(fn (array $line): float => (float) $line['line_total']), 2);
            $zoneCharge = $rate === null || $byZone->isEmpty() || $rate->isFreeFor($subtotal)
                ? 0.0
                : round($rate->chargeFor($weight) + $byZone->sum('class_charge'), 2);
            $shares = OrderShipping::spread($zoneCharge, $byZone->pluck('weight', 'id')->all());

            foreach ($parcel as $line) {
                $charges[$line['id']] = [
                    'total' => round($line['fixed'] + ($shares[$line['id']] ?? 0), 2),
                    'fixed' => $line['fixed'],
                ];
            }
            $handlingDays = (int) $parcel->max('handling_days');

            return [
                'seller_id' => $sellerId ?: null,
                'seller' => $names[$sellerId] ?? null,
                'charge' => round($zoneCharge + $parcel->sum('fixed'), 2),
                'weight' => $weight,
                'items_count' => (int) $parcel->sum('quantity'),
                // How much more this parcel needs for free delivery; null when there is nothing to reach.
                'free_remaining' => $zoneCharge > 0 && $rate->freeOver ? round(max(0, $rate->freeOver - $subtotal), 2) : null,
                'min_days' => $rate?->minDays !== null ? $rate->minDays + $handlingDays : null,
                'max_days' => $rate?->maxDays !== null ? $rate->maxDays + $handlingDays : null,
            ];
        })->values();

        return [
            'status' => $needsArea ? self::STATUS_NEEDS_AREA : self::STATUS_READY,
            'total' => round($parcels->sum('charge'), 2),
            'charges' => $charges,
            'parcels' => $parcels->all(),
            'zone' => $zone['name'] ?? null,
            'separate_parcels' => $separate,
            'min_days' => $zone ? $parcels->max('min_days') : null,
            'max_days' => $zone ? $parcels->max('max_days') : null,
        ];
    }

    /** The part of a quote the storefront shows. */
    public function present(array $quote, ?int $locationId): array
    {
        return [
            'enabled' => $this->zones->enabled(),
            'area_id' => $locationId,
            ...array_intersect_key($quote, array_flip(['status', 'zone', 'min_days', 'max_days', 'separate_parcels'])),
            'parcels' => $quote['status'] === self::STATUS_READY ? $quote['parcels'] : [],
        ];
    }

    public function sellersReceiveCharges(): bool
    {
        return $this->sellers->separateParcels() && $this->sellers->sellersReceiveCharges();
    }

    /** @return array{fixed: float, by_zone: bool, weight: float, class_charge: float, handling_days: int} */
    private function measure(array $line, bool $hasZones): array
    {
        $perUnit = $this->settings->value('shipping.fixed_charge_per', 'product') === 'unit';
        $classCharges = (array) $this->settings->value('shipping.class_charges', []);
        $measured = ['fixed' => 0.0, 'by_zone' => false, 'weight' => 0.0, 'class_charge' => 0.0, 'handling_days' => 0];

        foreach ($this->parts($line) as [$product, $variant, $quantity]) {
            $measured['handling_days'] = max($measured['handling_days'], (int) $product->handling_time);
            if ($product->product_type !== 'physical' || $product->shipping_type === 'free') {
                continue;
            }
            if ($product->shipping_type === 'flat' || ! $hasZones) {
                $measured['fixed'] += (float) $product->shipping_cost * ($perUnit ? $quantity : 1);

                continue;
            }
            $measured['by_zone'] = true;
            $measured['weight'] += $this->unitWeight($product, $variant) * $quantity;
            $measured['class_charge'] += (float) ($classCharges[$product->shipping_class] ?? 0) * $quantity;
        }
        $measured['fixed'] = round($measured['fixed'], 2);

        return $measured;
    }

    /**
     * A bundle ships as the products inside it.
     *
     * @return array<int, array{0: EcommerceProduct, 1: ?EcommerceProductVariant, 2: int}>
     */
    private function parts(array $line): array
    {
        $quote = $line['product']->getAttribute('bundle_quote');
        if (! is_array($quote)) {
            return [[$line['product'], $line['variant'], (int) $line['quantity']]];
        }
        $items = $line['product']->bundle->items->keyBy('id');

        return collect($quote['components'])
            ->map(function (array $row) use ($items, $line): ?array {
                $component = $items->get($row['id'])?->product;

                return $component ? [
                    $component,
                    $component->variants->firstWhere('id', $row['variant_id']),
                    (int) $row['quantity'] * (int) $line['quantity'],
                ] : null;
            })
            ->filter()
            ->values()
            ->all();
    }

    /** Couriers bill the real weight or the space a parcel takes, whichever is higher. */
    private function unitWeight(EcommerceProduct $product, ?EcommerceProductVariant $variant): float
    {
        $weight = (float) ($variant?->weight ?: $product->package_weight ?: $product->weight);
        $divisor = (float) $this->settings->value('shipping.volumetric_divisor', 0);
        if ($divisor <= 0) {
            return $weight;
        }
        $volume = fn (string $prefix): float => (float) $product->getAttribute($prefix.'length')
            * (float) $product->getAttribute($prefix.'width')
            * (float) $product->getAttribute($prefix.'height');

        return max($weight, ($volume('package_') ?: $volume('')) / $divisor);
    }
}
