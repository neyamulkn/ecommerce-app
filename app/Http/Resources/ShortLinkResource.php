<?php

namespace App\Http\Resources;

use App\Services\ShortLinks\ShortLinkService;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class ShortLinkResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'title' => $this->title,
            'short_url' => app(ShortLinkService::class)->shortUrl($this->resource),
            'destination_url' => $this->destination_url,
            'click_count' => $this->click_count,
            'first_clicked_at' => $this->first_clicked_at?->toISOString(),
            'last_clicked_at' => $this->last_clicked_at?->toISOString(),
            'expires_at' => $this->expires_at?->toISOString(),
            'is_active' => $this->is_active,
            'created_at' => $this->created_at?->toISOString(),
        ];
    }
}
