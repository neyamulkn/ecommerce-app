<?php

namespace Modules\OffersPromotions\Services;

use Illuminate\Validation\ValidationException;
use Modules\OffersPromotions\Models\Offer;
use Modules\OffersPromotions\Models\OfferItem;

class OfferPricingService
{
    /** @return array<int|string, int> Discount in minor units, keyed by cart line ID. */
    public function fixedItemDiscounts(Offer $offer, array $lines): array
    {
        $perUnit = max(0, (int) round((float) $offer->discount_value * 100));
        $remainingCap = $offer->maximum_discount !== null
            ? max(0, (int) round((float) $offer->maximum_discount * 100))
            : PHP_INT_MAX;
        $allocations = [];

        foreach ($lines as $line) {
            $base = max(0, (int) round((float) $line['line_total'] * 100));
            $quantity = max(1, (int) $line['quantity']);
            $allocations[$line['id']] = min($base, $perUnit * $quantity, $remainingCap);
            $remainingCap -= $allocations[$line['id']];
        }

        return $allocations;
    }

    public function entryPrice(Offer $offer, float $currentPrice, array $input): ?float
    {
        if ($offer->pricing_mode === 'automatic') {
            return null;
        }

        $discountPercentage = $offer->pricing_mode === 'discount_range'
            ? (float) ($input['discount_percentage'] ?? 0)
            : null;
        if ($discountPercentage !== null && ! $this->discountWithinRange($offer, $discountPercentage)) {
            throw ValidationException::withMessages([
                'discount_percentage' => 'Discount must be within the allowed range.',
            ]);
        }

        $price = match ($offer->pricing_mode) {
            'fixed_price' => (float) $offer->fixed_offer_price,
            'price_range' => (float) ($input['offer_price'] ?? 0),
            'discount_range' => round($currentPrice * (1 - $discountPercentage / 100), 2),
            default => 0,
        };

        if ($offer->pricing_mode === 'price_range' && ! $this->priceWithinRange($offer, $price)) {
            throw ValidationException::withMessages(['offer_price' => 'Offer price must be within the allowed range.']);
        }
        if ($price <= 0 || $price >= $currentPrice) {
            throw ValidationException::withMessages(['offer_price' => 'Offer price must be below the current product price.']);
        }
        if (! $this->meetsPriceProtection($offer, $currentPrice, $price)) {
            throw ValidationException::withMessages(['offer_price' => 'Offer price does not meet the discount or price limit.']);
        }

        return $price;
    }

    public function runtimePrice(Offer $offer, float $currentPrice, ?OfferItem $item): ?float
    {
        $price = match ($offer->pricing_mode) {
            'fixed_price' => (float) $offer->fixed_offer_price,
            'price_range', 'discount_range' => (float) ($item?->offer_price ?? 0),
            default => 0,
        };

        if ($price <= 0 || $price >= $currentPrice) {
            return null;
        }
        if ($offer->pricing_mode === 'price_range' && ! $this->priceWithinRange($offer, $price)) {
            return null;
        }
        if ($offer->pricing_mode === 'discount_range'
            && ! $this->discountWithinRange($offer, (($currentPrice - $price) / $currentPrice) * 100)) {
            return null;
        }

        return $this->meetsPriceProtection($offer, $currentPrice, $price) ? $price : null;
    }

    private function priceWithinRange(Offer $offer, float $price): bool
    {
        return $price >= (float) $offer->minimum_offer_price
            && $price <= (float) $offer->maximum_offer_price;
    }

    private function discountWithinRange(Offer $offer, float $discount): bool
    {
        return $discount + 0.0001 >= (float) data_get($offer->settings, 'minimum_seller_discount_percent', 0)
            && $discount <= (float) data_get($offer->settings, 'maximum_seller_discount_percent', 100) + 0.0001;
    }

    private function meetsPriceProtection(Offer $offer, float $currentPrice, float $price): bool
    {
        $minimumDiscount = (float) data_get($offer->settings, 'minimum_discount_percent', 0);
        $maximumPrice = (float) data_get($offer->settings, 'maximum_price_cap', 0);

        return ($minimumDiscount <= 0 || (($currentPrice - $price) / $currentPrice) * 100 + 0.0001 >= $minimumDiscount)
            && ($maximumPrice <= 0 || $price <= $maximumPrice);
    }
}
