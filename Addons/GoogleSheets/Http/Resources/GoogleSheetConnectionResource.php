<?php

namespace Addons\GoogleSheets\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class GoogleSheetConnectionResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'uuid' => $this->uuid,
            'name' => $this->name,
            'sheet_url' => $this->sheet_url,
            'is_active' => $this->is_active,
            'field_mappings' => $this->field_mappings ?? [],
            'detected_columns' => $this->detected_columns ?? [],
            'lead_source' => $this->lead_source,
            'lead_status' => $this->lead_status,
            'lead_priority' => $this->lead_priority,
            'assigned_to' => $this->assigned_to,
            'assignee' => $this->whenLoaded('assignee', fn () => $this->assignee?->only(['id', 'name', 'email'])),
            'store_unmapped_columns' => $this->store_unmapped_columns,
            'skip_duplicate_phone' => $this->skip_duplicate_phone,
            'received_count' => $this->received_count,
            'failed_count' => $this->whenHas('failed_count'),
            'last_received_at' => $this->last_received_at,
            'webhook_url' => $this->webhookUrl(),
            'created_at' => $this->created_at,
        ];
    }
}
