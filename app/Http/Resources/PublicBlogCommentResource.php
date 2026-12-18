<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class PublicBlogCommentResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'parent_id' => $this->parent_id,
            'name' => $this->name,
            'content' => $this->content,
            'created_at' => $this->created_at?->toIso8601String(),
            'replies' => PublicBlogCommentResource::collection($this->whenLoaded('replies')),
        ];
    }
}
