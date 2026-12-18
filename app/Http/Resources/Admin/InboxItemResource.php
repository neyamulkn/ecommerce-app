<?php

namespace App\Http\Resources\Admin;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class InboxItemResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'type' => $this->item_type,
            'subject' => $this->subject,
            'status' => $this->status,
            'priority' => $this->priority,
            'preview' => $this->last_message_preview,
            'unread_count' => (int) ($this->user_unread_count ?? $this->unread_count),
            'enquiry_details' => $this->resource->getAttribute('enquiry_details'),
            'created_at' => $this->created_at?->toISOString(),
            'last_activity_at' => $this->last_activity_at?->toISOString(),
            'contact' => $this->whenLoaded('contact', fn (): ?array => $this->contact ? [
                'id' => $this->contact->id,
                'name' => $this->contact->name ?: 'Unknown customer',
                'email' => $this->contact->email,
                'phone' => $this->contact->phone,
                'avatar_url' => $this->contact->avatar_url,
            ] : null),
            'assignee' => $this->whenLoaded('assignee', fn (): ?array => $this->assignee ? [
                'id' => $this->assignee->id,
                'name' => $this->assignee->name,
                'avatar_url' => $this->assignee->photo_url,
            ] : null),
            'assignees' => $this->whenLoaded('assignees', fn () => $this->assignees->map(fn ($user): array => [
                'id' => $user->id,
                'name' => $user->name,
                'avatar_url' => $user->photo_url,
            ])->values()),
            'sources' => $this->whenLoaded('sources', fn () => $this->sources->map(fn ($source): array => [
                'id' => $source->id,
                'provider' => $source->provider_key,
                'type' => $source->source_type,
                'channel' => $source->channel,
                'is_primary' => (bool) $source->is_primary,
                'can_reply' => (bool) $source->can_reply,
                'can_assign' => (bool) ($source->can_assign ?? false),
                'supports_internal' => (bool) ($source->supports_internal ?? false),
                'supports_attachments' => (bool) ($source->supports_attachments ?? false),
                'attachment_rules' => $source->attachment_rules ?? [],
            ])->values()),
        ];
    }
}
