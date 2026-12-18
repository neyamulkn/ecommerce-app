<?php

namespace Addons\SellerSubscriptions\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class SellerSubscriptionResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'status' => $this->status,
            'starts_at' => $this->starts_at?->toISOString(),
            'trial_ends_at' => $this->trial_ends_at?->toISOString(),
            'current_period_ends_at' => $this->current_period_ends_at?->toISOString(),
            'cancelled_at' => $this->cancelled_at?->toISOString(),
            'ends_at' => $this->ends_at?->toISOString(),
            'seller' => $this->whenLoaded('seller', fn (): array => [
                'id' => $this->seller->id,
                'name' => $this->seller->display_name,
            ]),
            'plan' => $this->whenLoaded('plan', fn (): array => [
                'id' => $this->plan->id,
                'name' => $this->plan->name,
                'billing_interval' => $this->plan->billing_interval,
                'commission_behavior' => $this->plan->commission_behavior,
                'commission_value' => $this->plan->commission_value !== null ? (float) $this->plan->commission_value : null,
            ]),
        ];
    }
}
