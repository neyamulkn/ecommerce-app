<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class CustomerAudienceResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'name' => $this->name,
            'description' => $this->description,
            'type' => $this->type,
            'filters' => $this->type === 'dynamic' ? ($this->filters ?? []) : [],
            'member_ids' => $this->whenLoaded('members', fn () => $this->members->modelKeys()),
            'estimated_count' => (int) $this->estimated_count,
            'rules_version' => (int) $this->rules_version,
            'is_active' => (bool) $this->is_active,
            'created_at' => $this->created_at?->toIso8601String(),
            'updated_at' => $this->updated_at?->toIso8601String(),
        ];
    }
}
