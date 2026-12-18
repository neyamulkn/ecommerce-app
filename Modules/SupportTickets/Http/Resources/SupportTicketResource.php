<?php

namespace Modules\SupportTickets\Http\Resources;

use App\Http\Resources\Admin\ActivityTimelineResource;
use Illuminate\Http\Resources\Json\JsonResource;

class SupportTicketResource extends JsonResource
{
    public function toArray($request): array
    {
        $user = $request->user();
        $canReply = $user ? $this->canReply($user) : false;

        return [
            'id' => $this->id,
            'ticket_number' => $this->ticket_number,
            'subject' => $this->subject,
            'description' => $this->description,
            'category_id' => $this->category_id,
            'category' => $this->whenLoaded('category', fn () => [
                'id' => $this->category->id,
                'name' => $this->category->name,
                'color' => $this->category->color,
                'icon' => $this->category->icon,
            ]),
            'priority' => $this->priority,
            'status' => $this->status,
            'module' => $this->module,
            'related_type' => $this->related_type,
            'order_ref' => $this->order_ref,
            'source' => $this->source,
            'customer_name' => $this->customer_name,
            'customer_email' => $this->customer_email,
            'customer_phone' => $this->customer_phone,
            'customer_address' => $this->customer_address,
            'customer_id' => $this->customer_id,
            'customer' => $this->whenLoaded('customer', fn () => $this->customer ? [
                'id' => $this->customer->id,
                'name' => $this->customer->name,
                'email' => $this->customer->email,
                'phone' => $this->customer->phone,
                'address' => $this->customer->billingAddress(),
                'customer_code' => $this->customer->customer_code,
            ] : null),
            'assigned_to' => $this->assigned_to,
            'assignee' => $this->whenLoaded('assignee', fn () => $this->assignee ? [
                'id' => $this->assignee->id,
                'name' => $this->assignee->name,
            ] : null),
            'assignees' => $this->whenLoaded('assignees', fn () => $this->assignees->map(fn ($staff): array => [
                'id' => $staff->id,
                'name' => $staff->name,
                'email' => $staff->email,
            ])->values()),
            'can_reply' => $canReply,
            'first_response_at' => $this->first_response_at?->toISOString(),
            'first_response_due_at' => $this->first_response_due_at?->toISOString(),
            'first_response_breached_at' => $this->first_response_breached_at?->toISOString(),
            'resolved_at' => $this->resolved_at?->toISOString(),
            'closed_at' => $this->closed_at?->toISOString(),
            'due_at' => $this->due_at?->toISOString(),
            'replies_count' => $this->whenCounted('replies'),
            'resolution_breached_at' => $this->resolution_breached_at?->toISOString(),
            'attachments' => SupportTicketAttachmentResource::collection($this->whenLoaded('ticketAttachments')),
            'created_at' => $this->created_at?->toISOString(),
            'activity_logs' => ActivityTimelineResource::collection($this->whenLoaded('activityLogs')),
            'updated_at' => $this->updated_at?->toISOString(),
        ];
    }
}
