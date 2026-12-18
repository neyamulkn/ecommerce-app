<?php

namespace Modules\OffersPromotions\OfferTypes;

use App\Services\Discounts\Data\DiscountBenefit;
use Illuminate\Validation\Rule;
use Modules\OffersPromotions\Contracts\OfferTypeHandler;
use Modules\OffersPromotions\Models\Offer;

class StandardOfferHandler implements OfferTypeHandler
{
    public function settingRules(): array
    {
        return [
            'offer_quantity' => ['nullable', 'integer', 'min:1', 'max:1000000000'],
            'per_customer_limit' => ['nullable', 'integer', 'min:1', 'max:1000000000'],
            'per_order_limit' => ['nullable', 'integer', 'min:1', 'max:1000000000'],
            'default_offer_quantity' => ['nullable', 'integer', 'min:1', 'max:1000000000'],
            'clearance_run_until' => ['nullable', Rule::in(['stock', 'end_date', 'either'])],
            'show_countdown' => ['nullable', 'boolean'],
            'show_offer_badge' => ['nullable', 'boolean'],
            'badge_text' => ['nullable', 'string', 'max:60'],
            'show_on_product_card' => ['nullable', 'boolean'],
            'show_on_product_details' => ['nullable', 'boolean'],
            'feature_on_homepage' => ['nullable', 'boolean'],
            'show_on_offers_page' => ['nullable', 'boolean'],
            'show_in_flash_section' => ['nullable', 'boolean'],
            'show_clearance_badge' => ['nullable', 'boolean'],
            'seller_participation_mode' => ['nullable', Rule::in(['admin_only', 'open', 'selected'])],
            'submission_deadline' => ['nullable', 'date'],
            'minimum_discount_percent' => ['nullable', 'numeric', 'gt:0', 'lt:100'],
            'maximum_price_cap' => ['nullable', 'numeric', 'gt:0', 'max:999999999'],
            'minimum_seller_discount_percent' => ['nullable', 'numeric', 'gt:0', 'lt:100'],
            'maximum_seller_discount_percent' => ['nullable', 'numeric', 'gt:0', 'lt:100'],
        ];
    }

    public function settingKeys(): array
    {
        return array_keys($this->settingRules());
    }

    public function eligibleLines(Offer $offer, array $lines, bool $cartContext): array
    {
        return $lines;
    }

    public function benefit(Offer $offer, int $eligibleSubtotal): DiscountBenefit
    {
        return new DiscountBenefit(
            type: $offer->discount_type,
            value: (float) $offer->discount_value,
            maximumDiscount: $offer->maximum_discount !== null
                ? (float) $offer->maximum_discount
                : null,
        );
    }
}
