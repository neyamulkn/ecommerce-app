<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class BlogPostResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id, 'title' => $this->title, 'slug' => $this->slug, 'excerpt' => $this->excerpt, 'content' => $this->content,
            'featured_image_url' => $this->featured_image_url, 'featured_image_alt' => $this->featured_image_alt, 'status' => $this->status,
            'is_featured' => $this->is_featured, 'allow_comments' => $this->allow_comments, 'published_at' => $this->published_at?->toIso8601String(),
            'scheduled_at' => $this->scheduled_at?->toIso8601String(), 'seo_title' => $this->seo_title, 'seo_description' => $this->seo_description, 'seo_image_url' => $this->seo_image,
            'canonical_url' => $this->canonical_url, 'focus_keyword' => $this->focus_keyword, 'view_count' => $this->view_count, 'reading_time' => $this->reading_time,
            'author' => $this->whenLoaded('author', fn () => ['id' => $this->author->id, 'name' => $this->author->name, 'photo_url' => $this->author->photo_url]),
            'category' => $this->whenLoaded('category', fn () => $this->category ? ['id' => $this->category->id, 'name' => $this->category->name, 'slug' => $this->category->slug, 'color' => $this->category->color] : null),
            'tags' => $this->whenLoaded('tags', fn () => $this->tags->map->only(['id', 'name', 'slug'])),
            'comments_count' => $this->whenCounted('comments'), 'created_at' => $this->created_at?->toIso8601String(), 'updated_at' => $this->updated_at?->toIso8601String(), 'deleted_at' => $this->deleted_at?->toIso8601String(),
        ];
    }
}
