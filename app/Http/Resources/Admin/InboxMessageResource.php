<?php

namespace App\Http\Resources\Admin;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class InboxMessageResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'direction' => $this->direction,
            'visibility' => $this->visibility,
            'sender_type' => $this->sender_type,
            'sender_id' => $this->sender_id,
            'sender_name' => $this->sender_name,
            'type' => $this->message_type,
            'body' => $this->body,
            'status' => $this->status,
            'reply_to_id' => $this->reply_to_id,
            'created_at' => $this->created_at?->toISOString(),
            'edited_at' => $this->edited_at?->toISOString(),
            'is_own' => (bool) ($this->is_own ?? false),
            'actions' => array_values($this->actions ?? []),
            'staff_seen_by' => array_values($this->staff_seen_by ?? []),
            'source' => $this->whenLoaded('source', fn (): ?array => $this->source ? [
                'id' => $this->source->id,
                'provider' => $this->source->provider_key,
                'type' => $this->source->source_type,
                'channel' => $this->source->channel,
            ] : null),
            'attachments' => $this->whenLoaded('attachments', fn () => $this->attachments->map(fn ($attachment): array => [
                'id' => $attachment->id,
                'kind' => $attachment->kind,
                'name' => $attachment->name,
                'mime_type' => $attachment->mime_type,
                'size' => $attachment->size,
                'url' => $attachment->url,
                'preview_url' => $attachment->preview_url,
            ])->values()),
            'deliveries' => $this->whenLoaded('deliveries', fn () => $this->deliveries->map(fn ($delivery): array => [
                'channel' => $delivery->channel,
                'status' => $delivery->status,
                'error' => $delivery->error_message,
            ])->values()),
        ];
    }
}
