<?php

namespace Addons\GoogleSheets\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class GoogleSheetSubmissionResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'connection' => $this->whenLoaded('connection', fn () => $this->connection?->only(['id', 'name'])),
            'row_key' => $this->row_key,
            'payload' => $this->payload ?? [],
            'status' => $this->status,
            'lead_id' => $this->lead_id,
            'error' => $this->error,
            'attempts' => $this->attempts,
            'processed_at' => $this->processed_at,
            'created_at' => $this->created_at,
        ];
    }
}
