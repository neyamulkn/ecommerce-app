<?php

namespace Modules\OffersPromotions\OfferTypes;

use App\Services\Discounts\Data\DiscountBenefit;
use Modules\OffersPromotions\Models\Offer;

class BundleOfferHandler extends StandardOfferHandler
{
    public function settingRules(): array
    {
        return [
            ...parent::settingRules(),
            'minimum_products' => ['required', 'integer', 'min:2', 'max:1000'],
            'maximum_products' => ['required', 'integer', 'same:settings.minimum_products'],
            'bundle_price' => ['required', 'numeric', 'gt:0', 'max:999999999'],
        ];
    }

    public function eligibleLines(Offer $offer, array $lines, bool $cartContext): array
    {
        // Checkout prices whole cart lines. Until bundle quantities are allocated
        // per unit, discounting a line with quantity > 1 would also discount units
        // outside the bundle.
        if (! $cartContext || collect($lines)->contains(fn (array $line): bool => (int) $line['quantity'] !== 1)) {
            return [];
        }

        $minimum = max(2, (int) data_get($offer->settings, 'minimum_products', 2));
        $eligible = collect($lines)
            ->unique(fn (array $line): int => (int) $line['product_id'])
            ->take($minimum)
            ->values();

        return $eligible->count() === $minimum ? $eligible->all() : [];
    }

    public function benefit(Offer $offer, int $eligibleSubtotal): DiscountBenefit
    {
        $bundlePrice = data_get($offer->settings, 'bundle_price');
        if (filled($bundlePrice)) {
            return new DiscountBenefit(
                type: 'fixed',
                value: max(0, ($eligibleSubtotal / 100) - (float) $bundlePrice),
            );
        }

        return parent::benefit($offer, $eligibleSubtotal);
    }
}
