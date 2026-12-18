<?php

namespace Modules\BusinessShowcase\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class BusinessShowcaseClientResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        $relationship = strtolower((string) (
            $this->extra_data['relationship']
            ?? $this->extra_data['relationship_type']
            ?? 'client'
        ));

        return [
            'id' => $this->id,
            'name' => $this->title,
            'description' => $this->short_description,
            'logo' => $this->featured_image,
            'website_url' => $this->website_url,
            'relationship' => in_array($relationship, ['client', 'partner'], true)
                ? $relationship
                : 'client',
            'industry' => $this->extra_data['industry'] ?? null,
            'is_featured' => $this->is_featured,
        ];
    }
}
