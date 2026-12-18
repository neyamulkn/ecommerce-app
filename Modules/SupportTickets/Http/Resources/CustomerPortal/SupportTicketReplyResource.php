<?php

namespace Modules\SupportTickets\Http\Resources\CustomerPortal;

use Illuminate\Http\Resources\Json\JsonResource;
use Modules\SupportTickets\Services\SupportTicketSettingsService;

class SupportTicketReplyResource extends JsonResource
{
    public function toArray($request): array
    {
        $isCustomer = $this->author_type === 'customer';
        $agent = $this->author_type === 'staff' && $this->relationLoaded('author')
            ? $this->author
            : null;
        $identity = app(SupportTicketSettingsService::class)->customerIdentity($agent);

        return [
            'id' => $this->id,
            'message' => $this->message,
            'author_name' => $isCustomer ? 'You' : $identity['name'],
            'author_avatar_url' => $isCustomer ? null : $identity['avatar_url'],
            'author_type' => $this->author_type,

            'attachments' => SupportTicketAttachmentResource::collection($this->whenLoaded('attachments')),
            'created_at' => $this->created_at?->toISOString(),
            'updated_at' => $this->updated_at?->toISOString(),
        ];
    }
}
