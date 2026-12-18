<?php

namespace Modules\OffersPromotions\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class StorefrontOfferCardResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'name' => $this->name,
            'slug' => $this->slug,
            'benefit_type' => $this->benefit_type,
            'benefit_label' => config("offers-promotions.benefit_types.{$this->benefit_type}.label", $this->benefit_type),
            'sale_mode' => $this->sale_mode,
            'description' => $this->description,
            'discount_type' => $this->discount_type,
            'discount_value' => $this->discount_value,
            'pricing_mode' => $this->pricing_mode,
            'fixed_offer_price' => $this->fixed_offer_price,
            'minimum_offer_price' => $this->minimum_offer_price,
            'maximum_offer_price' => $this->maximum_offer_price,
            'minimum_seller_discount_percent' => data_get($this->settings, 'minimum_seller_discount_percent'),
            'maximum_seller_discount_percent' => data_get($this->settings, 'maximum_seller_discount_percent'),
            'bundle_price' => data_get($this->settings, 'bundle_price'),
            'bundle_product_count' => data_get($this->settings, 'minimum_products'),
            'minimum_purchase' => $this->minimum_purchase,
            'maximum_discount' => $this->maximum_discount,
            'starts_at' => $this->starts_at?->toIso8601String(),
            'ends_at' => $this->ends_at?->toIso8601String(),
            'countdown' => $this->sale_mode === 'flash'
                && (bool) data_get($this->settings, 'show_countdown')
                && $this->ends_at !== null,
            'show_offer_badge' => (bool) data_get($this->settings, 'show_offer_badge', true),
            'badge_text' => data_get($this->settings, 'badge_text'),
            'show_on_product_card' => (bool) data_get($this->settings, 'show_on_product_card', true),
            'show_on_product_details' => (bool) data_get($this->settings, 'show_on_product_details', true),
            'feature_on_homepage' => (bool) data_get($this->settings, 'feature_on_homepage'),
            'account_required' => $this->customer_scope !== 'everyone'
                || filled(data_get($this->settings, 'per_customer_limit')),
            'href' => "/offers/{$this->slug}",
        ];
    }
}
