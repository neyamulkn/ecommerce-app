<?php

namespace App\Http\Resources\Admin;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class InvoiceAttachmentResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'media_id' => $this->media_id,
            'file_name' => $this->media?->original_name,
            'file_size' => $this->media?->size_bytes,
            'mime_type' => $this->media?->mime_type,
            'url' => $this->media?->url,
            'created_at' => $this->created_at?->toISOString(),
        ];
    }
}
