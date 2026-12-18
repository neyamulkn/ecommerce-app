<?php

namespace Modules\SupportTickets\Http\Resources\CustomerPortal;

use Illuminate\Http\Resources\Json\JsonResource;

class SupportTicketAttachmentResource extends JsonResource
{
    public function toArray($request): array
    {
        return [
            'id' => $this->id,
            'file_name' => $this->file_name,
            'file_type' => $this->file_type,
            'file_size' => $this->file_size,
            'download_url' => url("/api/v1/customer/support-tickets/{$this->ticket_id}/attachments/{$this->id}/download"),
            'created_at' => $this->created_at?->toISOString(),
        ];
    }
}
