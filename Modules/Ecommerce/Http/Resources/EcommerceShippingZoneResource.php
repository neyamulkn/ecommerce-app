<?php

namespace Modules\Ecommerce\Http\Resources;

use App\Models\Location;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class EcommerceShippingZoneResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            ...$this->resource->only([
                'id', 'name', 'base_charge', 'included_weight', 'extra_charge', 'free_over',
                'min_days', 'max_days', 'cod_allowed', 'is_fallback', 'is_active', 'sort_order',
            ]),
            'locations' => $this->locations
                ->map(fn (Location $location): array => $location->only(['id', 'name', 'type', 'parent_id']))
                ->sortBy('name')
                ->values(),
        ];
    }
}
