<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class NotificationRecipientResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        $data = $this->notificationData();

        return [
            'id' => $this->id,
            'notification_id' => $this->notification_id,
            'user_id' => $this->user_id,
            'seen_at' => $this->seen_at?->toISOString(),
            'read_at' => $this->read_at?->toISOString(),
            'is_seen' => $this->is_seen,
            'is_read' => $this->is_read,
            'created_at' => $this->created_at?->toISOString(),

            'notification' => [
                'id' => $this->notification?->id,
                'type' => $this->notification?->type,
                'title' => $this->notification?->title,
                'message' => $this->notification?->message,
                'data' => $data,
                'channel' => $this->notification?->channel,
                'priority' => $this->notification?->priority,
                'created_at' => $this->notification?->created_at?->toISOString(),
                'creator' => [
                    'id' => $this->notification?->creator?->id,
                    'name' => $this->notification?->creator?->name,
                    'avatar' => $this->notification?->creator?->photo_url,
                ],
            ],
        ];
    }

    private function notificationData(): array
    {
        $data = (array) ($this->notification?->data ?? []);
        $route = $data['route'] ?? null;

        if (! is_string($route) || trim($route) === '') {
            return $data;
        }

        $data['url'] = filter_var($route, FILTER_VALIDATE_URL) ? $route : url($route);
        $data['action_url'] = $data['url'];

        return $data;
    }
}
