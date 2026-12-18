<?php

namespace Modules\SupportTickets\Http\Resources;

use Illuminate\Http\Resources\Json\JsonResource;

class SupportTicketAttachmentResource extends JsonResource
{
    public function toArray($request): array
    {
        return [
            'id' => $this->id,
            'file_name' => $this->file_name,
            'name' => $this->file_name,
            'file_type' => $this->file_type,
            'type' => $this->file_type,
            'file_size' => $this->file_size,
            'size_bytes' => $this->file_size,
            'is_private' => str_starts_with($this->file_path, 'private:'),
            'url' => str_starts_with($this->file_path, 'private:')
                ? url("/api/v1/admin/support-tickets/{$this->ticket_id}/attachments/{$this->id}/download")
                : $this->file_path,
            'created_at' => $this->created_at?->toISOString(),
        ];
    }
}
