<?php

namespace App\Http\Resources\Admin\Location;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class LocationResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'parent_id' => $this->parent_id,
            'type' => $this->type,
            'name' => $this->name,
            'slug' => $this->slug,
            'country_code' => $this->country_code,
            'postal_code' => $this->postal_code,
            'timezone' => $this->timezone,
            'currency_code' => $this->currency_code,
            'phone_code' => $this->phone_code,
            'latitude' => $this->latitude,
            'longitude' => $this->longitude,
            'image' => $this->image,
            'banner_image' => $this->banner_image,
            'is_featured' => $this->is_featured,
            'supported_modules' => $this->supported_modules ?? [],
            'description' => $this->description,
            'sort_order' => $this->sort_order,
            'status' => $this->status,
            'parent' => new self($this->whenLoaded('parent')),
            'children_count' => $this->whenCounted('children'),
            'created_at' => $this->created_at?->toISOString(),
            'updated_at' => $this->updated_at?->toISOString(),
        ];
    }
}
