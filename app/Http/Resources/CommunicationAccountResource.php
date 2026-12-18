<?php

namespace App\Http\Resources;

use App\Support\ModuleStatus;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class CommunicationAccountResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        if (! $request->attributes->has('communication_marketing_enabled')) {
            $request->attributes->set('communication_marketing_enabled', ModuleStatus::enabled('marketing'));
        }

        return [
            'id' => $this->id,
            'label' => $this->label,
            'channel' => $this->channel,
            'provider' => $this->provider,
            'external_id' => $this->external_id,
            'managed_by_conversations' => false,
            'settings' => $this->settings ?? [],
            'configured_secrets' => collect($this->encrypted_credentials ?? [])
                ->filter(fn (mixed $value): bool => filled($value))
                ->keys()
                ->all(),
            'is_active' => $this->is_active,
            'is_verified' => $this->is_verified,
            'is_default_transactional' => $this->is_default_transactional,
            'is_default_marketing' => $this->is_default_marketing,
            'marketing_enabled' => $request->attributes->get('communication_marketing_enabled'),
            'priority' => $this->priority,
            'hourly_limit' => $this->hourly_limit,
            'daily_limit' => $this->daily_limit,
            'default_provider_template_id' => $this->default_provider_template_id,
            'health_status' => $this->health_status,
            'last_tested_at' => $this->last_tested_at?->toISOString(),
            'last_error' => $this->last_error,
        ];
    }
}
