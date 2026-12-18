<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class BlogPostSummaryResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return collect((new BlogPostResource($this->resource))->toArray($request))->except(['content'])->all();
    }
}
