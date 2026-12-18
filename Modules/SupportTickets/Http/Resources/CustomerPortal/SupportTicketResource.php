<?php

namespace Modules\SupportTickets\Http\Resources\CustomerPortal;

use Illuminate\Http\Resources\Json\JsonResource;
use Modules\SupportTickets\Services\SupportTicketSettingsService;

class SupportTicketResource extends JsonResource
{
    public function toArray($request): array
    {
        $assignee = $this->relationLoaded('assignee') ? $this->assignee : null;
        $assigneeIdentity = app(SupportTicketSettingsService::class)->customerIdentity($assignee);

        return [
            'id' => $this->id,
            'ticket_number' => $this->ticket_number,
            'subject' => $this->subject,
            'description' => $this->description,
            'priority' => $this->priority,
            'status' => $this->status,
            'category' => $this->whenLoaded('category', fn () => $this->category ? [
                'id' => $this->category->id,
                'name' => $this->category->name,
                'color' => $this->category->color,
            ] : null),
            'assignee_name' => $this->relationLoaded('assignee') ? $assigneeIdentity['name'] : null,
            'assignee_avatar_url' => $this->relationLoaded('assignee') ? $assigneeIdentity['avatar_url'] : null,
            'replies_count' => $this->whenCounted('publicReplies'),
            'attachments' => SupportTicketAttachmentResource::collection($this->whenLoaded('ticketAttachments')),
            'replies' => SupportTicketReplyResource::collection($this->whenLoaded('publicReplies')),
            'created_at' => $this->created_at?->toISOString(),
            'updated_at' => $this->updated_at?->toISOString(),
            'resolved_at' => $this->resolved_at?->toISOString(),
            'closed_at' => $this->closed_at?->toISOString(),
        ];
    }
}
