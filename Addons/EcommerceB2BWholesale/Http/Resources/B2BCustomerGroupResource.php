<?php

namespace Addons\EcommerceB2BWholesale\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class B2BCustomerGroupResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'name' => $this->name,
            'slug' => $this->slug,
            'description' => $this->description,
            'assignment_method' => $this->assignment_method,
            'filters' => $this->filters ?? [],
            'estimated_count' => $this->estimated_count,
            'status' => $this->status,
            'sort_order' => $this->sort_order,
            'customers_count' => $this->whenCounted('customerProfiles'),
            'customer_ids' => $this->whenLoaded(
                'customerProfiles',
                fn () => $this->customerProfiles->pluck('customer_id')->map(fn ($id) => (int) $id)->values(),
            ),
            'created_at' => $this->created_at?->toISOString(),
            'updated_at' => $this->updated_at?->toISOString(),
        ];
    }
}
