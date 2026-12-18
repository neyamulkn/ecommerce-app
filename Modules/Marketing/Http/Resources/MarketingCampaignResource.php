<?php

namespace Modules\Marketing\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class MarketingCampaignResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'public_id' => $this->public_id,
            'name' => $this->name,
            'objective' => $this->objective,
            'status' => $this->status,
            'audience_id' => $this->audience_id,
            'audience' => $this->whenLoaded('audience'),
            'channels' => $this->whenLoaded('channels'),
            'scheduled_at' => $this->scheduled_at?->toISOString(),
            'daily_recipient_limit' => $this->daily_recipient_limit,
            'hourly_recipient_limit' => $this->hourly_recipient_limit,
            'sending_schedule' => $this->sending_schedule,
            'started_at' => $this->started_at?->toISOString(),
            'completed_at' => $this->completed_at?->toISOString(),
            'recipient_count' => $this->recipient_count,
            'sent_count' => $this->sent_count,
            'failed_count' => $this->failed_count,
            'remaining_count' => max(0, (int) $this->recipient_count - (int) $this->sent_count - (int) $this->failed_count),
            'queued_count' => (int) ($this->queued_count ?? 0),
            'opened_count' => (int) ($this->opened_count ?? 0),
            'clicked_count' => (int) ($this->clicked_count ?? 0),
            'replied_count' => (int) ($this->replied_count ?? 0),
            'tracking' => $this->tracking,
            'created_at' => $this->created_at?->toISOString(),
            'updated_at' => $this->updated_at?->toISOString(),
        ];
    }
}
