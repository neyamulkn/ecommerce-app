<?php

namespace Modules\MultiVendor\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class SellerCommissionRuleResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'name' => $this->name,
            'scope' => $this->scope,
            'seller_id' => $this->seller_id,
            'seller_name' => $this->seller?->display_name,
            'category_id' => $this->category_id,
            'category_name' => $this->category?->name,
            'calculation_type' => $this->calculation_type,
            'percentage_rate' => $this->percentage_rate !== null ? (float) $this->percentage_rate : null,
            'fixed_amount' => $this->fixed_amount !== null ? (float) $this->fixed_amount : null,
            'price_bands' => $this->whenLoaded('priceBands', fn () => $this->priceBands->map(fn ($band): array => [
                'id' => $band->id,
                'minimum_amount' => (float) $band->minimum_amount,
                'maximum_amount' => $band->maximum_amount !== null ? (float) $band->maximum_amount : null,
                'calculation_type' => $band->calculation_type,
                'percentage_rate' => $band->percentage_rate !== null ? (float) $band->percentage_rate : null,
                'fixed_amount' => $band->fixed_amount !== null ? (float) $band->fixed_amount : null,
            ])->values()),
            'starts_at' => $this->starts_at?->toISOString(),
            'ends_at' => $this->ends_at?->toISOString(),
            'is_active' => (bool) $this->is_active,
        ];
    }
}
