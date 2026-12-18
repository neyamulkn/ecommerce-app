<?php

namespace Modules\Ecommerce\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class EcommerceCouponResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id, 'code' => $this->code, 'name' => $this->name,
            'type' => $this->type, 'currency' => $this->currency, 'value' => $this->value,
            'minimum_purchase' => $this->minimum_purchase, 'maximum_discount' => $this->maximum_discount,
            'usage_limit' => $this->usage_limit, 'uses_per_customer' => $this->uses_per_customer,
            'is_active' => $this->is_active, 'starts_at' => $this->starts_at?->toIso8601String(),
            'ends_at' => $this->ends_at?->toIso8601String(),
            'conditions' => $this->when(
                $this->resource->relationLoaded('targets'),
                fn (): array => $this->resolvedConditions(),
            ),
            'used_count' => $this->whenHas('used_count'),
        ];
    }
}
