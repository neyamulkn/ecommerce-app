<?php

namespace Modules\Ecommerce\Support;

use Illuminate\Support\Collection;
use Modules\Ecommerce\Models\EcommerceOrder;
use Modules\Ecommerce\Models\EcommerceOrderItem;

/** The delivery charge of an order, split over its items. */
class OrderShipping
{
    /**
     * Splits an amount over weights in cents; the last share takes the rounding so the parts always add up.
     *
     * @param  array<int|string, float|int>  $weights
     * @return array<int|string, float>
     */
    public static function spread(float $amount, array $weights): array
    {
        $cents = (int) round($amount * 100);
        if ($cents <= 0 || $weights === []) {
            return array_map(fn (): float => 0.0, $weights);
        }
        if (array_sum($weights) <= 0) {
            $weights = array_map(fn (): int => 1, $weights);
        }

        $total = array_sum($weights);
        $lastKey = array_key_last(array_filter($weights, fn ($weight): bool => $weight > 0));
        $shares = array_map(fn ($weight): int => (int) floor($cents * $weight / $total), $weights);
        $shares[$lastKey] += $cents - array_sum($shares);

        return array_map(fn (int $share): float => $share / 100, $shares);
    }

    /** Orders placed before delivery was kept per item, or by staff with a typed charge, have nothing to split. */
    public static function isTracked(EcommerceOrder $order): bool
    {
        return is_array(data_get($order->metadata, 'shipping.parcels'));
    }

    public static function isPaidToSellers(EcommerceOrder $order): bool
    {
        return (bool) data_get($order->metadata, 'shipping.paid_to_sellers');
    }

    /**
     * The delivery charge that still applies after cancellations: a parcel with nothing left in it costs nothing,
     * and a product's own fixed charge goes away with the product. Returned items keep theirs: they were delivered.
     *
     * @param  Collection<int, EcommerceOrderItem>  $items
     */
    public static function remaining(EcommerceOrder $order, Collection $items): float
    {
        $separate = (bool) data_get($order->metadata, 'shipping.separate_parcels');
        $isKept = fn (EcommerceOrderItem $item): bool => (int) $item->quantity > (int) $item->cancelled_quantity;

        return round($items
            ->groupBy(fn (EcommerceOrderItem $item): int => $separate ? (int) $item->seller_id : 0)
            ->filter(fn (Collection $parcel): bool => $parcel->contains($isKept))
            ->flatten(1)
            ->sum(function (EcommerceOrderItem $item) use ($isKept): float {
                $paid = (float) $item->shipping_total;
                $charge = (float) data_get($item->pricing_snapshot, 'shipping_charge', 0);
                if ($isKept($item) || $charge <= 0) {
                    return $paid;
                }
                $fixed = (float) data_get($item->pricing_snapshot, 'shipping_fixed', 0);

                return round($paid * (1 - min(1, $fixed / $charge)), 2);
            }), 2);
    }
}
