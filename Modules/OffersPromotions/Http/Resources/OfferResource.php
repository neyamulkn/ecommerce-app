<?php

namespace Modules\OffersPromotions\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class OfferResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        $targets = $this->relationLoaded('targets') ? $this->targets : collect();

        return [
            'id' => $this->id,
            'name' => $this->name,
            'slug' => $this->slug,
            'benefit_type' => $this->benefit_type,
            'benefit_label' => config("offers-promotions.benefit_types.{$this->benefit_type}.label", ucwords(str_replace('_', ' ', $this->benefit_type))),
            'sale_mode' => $this->sale_mode,
            'sale_mode_label' => collect(config('offers-promotions.sale_modes', []))
                ->firstWhere('value', $this->sale_mode)['label'] ?? ucfirst($this->sale_mode),
            'status' => $this->status,
            'display_status' => $this->displayStatus(),
            'description' => $this->whenHas('description'),
            'discount_type' => $this->discount_type,
            'discount_value' => $this->discount_value,
            'pricing_mode' => $this->pricing_mode,
            'participation_required' => $this->participation_required,
            'product_count' => $this->whenHas('product_count'),
            'pending_product_count' => $this->whenHas('pending_product_count'),
            'rejected_product_count' => $this->whenHas('rejected_product_count'),
            'seller_count' => $this->whenHas('seller_count'),
            'order_count' => $this->whenHas('order_count'),
            'units_used' => $this->whenHas('units_used'),
            'discount_total' => $this->whenHas('discount_total'),
            'seller_tab_enabled' => $this->whenHas('seller_tab_enabled'),
            'fixed_offer_price' => $this->whenHas('fixed_offer_price'),
            'minimum_offer_price' => $this->whenHas('minimum_offer_price'),
            'maximum_offer_price' => $this->whenHas('maximum_offer_price'),
            'minimum_purchase' => $this->whenHas('minimum_purchase'),
            'maximum_discount' => $this->whenHas('maximum_discount'),
            'starts_at' => $this->starts_at?->toIso8601String(),
            'ends_at' => $this->ends_at?->toIso8601String(),
            'priority' => $this->priority,
            'allow_coupons' => $this->allow_coupons,
            'seller_participation' => $this->seller_participation,
            'approval_required' => $this->whenHas('approval_required'),
            'settings' => $this->whenHas('settings'),
            'product_scope' => $this->whenHas('product_scope'),
            'customer_scope' => $this->whenHas('customer_scope'),
            'eligibility_rules' => $this->whenHas('eligibility_rules'),
            'targets' => $this->when($this->relationLoaded('targets'), fn (): array => [
                'product_ids' => $this->targetIds($targets, 'product', 'product'),
                'category_ids' => $this->targetIds($targets, 'product', 'category'),
                'collection_ids' => $this->targetIds($targets, 'product', 'collection'),
                'excluded_product_ids' => $this->targetIds($targets, 'product', 'product', true),
                'customer_ids' => $this->targetIds($targets, 'customer', 'customer'),
                'audience_ids' => $this->targetIds($targets, 'customer', 'audience'),
                'seller_ids' => $this->targetIds($targets, 'seller', 'seller'),
            ]),
            'created_at' => $this->created_at?->toIso8601String(),
        ];
    }

    private function targetIds($targets, string $scope, string $type, bool $excluded = false): array
    {
        return $targets
            ->where('scope', $scope)
            ->where('target_type', $type)
            ->where('is_exclusion', $excluded)
            ->pluck('target_id')
            ->map(fn ($id): int => (int) $id)
            ->values()
            ->all();
    }

    private function displayStatus(): string
    {
        if ($this->status !== 'active') {
            return $this->status;
        }
        if ($this->starts_at?->isFuture()) {
            return 'scheduled';
        }
        if ($this->ends_at?->lte(now())) {
            return 'ended';
        }

        return 'active';
    }
}
