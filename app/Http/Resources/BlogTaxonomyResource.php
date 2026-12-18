<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class BlogTaxonomyResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return ['id' => $this->id, 'name' => $this->name, 'slug' => $this->slug, 'description' => $this->description ?? null, 'parent_id' => $this->parent_id ?? null, 'color' => $this->color ?? null, 'sort_order' => $this->sort_order ?? null, 'is_active' => $this->is_active, 'posts_count' => $this->whenCounted('posts')];
    }
}
