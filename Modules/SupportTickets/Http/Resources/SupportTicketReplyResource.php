<?php

namespace Modules\SupportTickets\Http\Resources;

use Illuminate\Http\Resources\Json\JsonResource;
use Illuminate\Support\Facades\Gate;
use Modules\SupportTickets\Models\SupportTicket;

class SupportTicketReplyResource extends JsonResource
{
    public function toArray($request): array
    {
        $user = $request->user();
        $ticket = $request->route('ticket');
        $canManage = $user && $ticket instanceof SupportTicket
            ? Gate::forUser($user)->allows('updateReply', [$ticket, $this->resource])
            : false;

        return [
            'id' => $this->id,
            'ticket_id' => $this->ticket_id,
            'message' => $this->message,
            'type' => $this->type,
            'is_internal' => $this->is_internal,
            'author_id' => $this->author_id,
            'author_name' => $this->author_name ?? $this->author?->name,
            'author_type' => $this->author_type,

            'can_edit' => $canManage,
            'can_delete' => $canManage,
            'staff_seen_by' => $this->staff_seen_by ?? [],
            'attachments' => SupportTicketAttachmentResource::collection($this->whenLoaded('attachments')),
            'created_at' => $this->created_at?->toISOString(),
            'updated_at' => $this->updated_at?->toISOString(),
        ];
    }
}
