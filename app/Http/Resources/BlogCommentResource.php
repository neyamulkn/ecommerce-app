<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class BlogCommentResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return ['id' => $this->id, 'post_id' => $this->blog_post_id, 'post' => $this->whenLoaded('post', fn () => $this->post?->only(['id', 'title', 'slug'])), 'parent_id' => $this->parent_id, 'parent' => $this->whenLoaded('parent', fn () => $this->parent?->only(['id', 'name', 'content'])), 'name' => $this->name, 'email' => $this->email, 'content' => $this->content, 'status' => $this->status, 'approved_at' => $this->approved_at?->toIso8601String(), 'created_at' => $this->created_at?->toIso8601String()];
    }
}
