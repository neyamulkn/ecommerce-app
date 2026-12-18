<?php

namespace Addons\SellerSubscriptions\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class SellerSubscriptionPlanResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'name' => $this->name,
            'slug' => $this->slug,
            'description' => $this->description,
            'billing_interval' => $this->billing_interval,
            'price' => (float) $this->price,
            'currency' => $this->currency,
            'commission_behavior' => $this->commission_behavior,
            'commission_value' => $this->commission_value !== null ? (float) $this->commission_value : null,
            'entitlements' => $this->whenLoaded('entitlements', fn (): array => $this->entitlements
                ->mapWithKeys(fn ($entitlement): array => [
                    $entitlement->feature_key => $entitlement->typedValue(),
                ])
                ->all(), []),
            'trial_days' => (int) $this->trial_days,
            'status' => $this->status,
            'sort_order' => (int) $this->sort_order,
            'active_subscriptions_count' => (int) ($this->active_subscriptions_count ?? 0),
            'created_at' => $this->created_at?->toISOString(),
            'updated_at' => $this->updated_at?->toISOString(),
        ];
    }
}
