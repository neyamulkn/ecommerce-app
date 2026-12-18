<?php

namespace App\Http\Resources\Admin;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class CommunicationProviderTemplateResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'account_id' => $this->communication_account_id,
            'account_label' => $this->whenLoaded('account', fn () => $this->account?->label),
            'channel' => $this->channel,
            'provider' => $this->provider,
            'name' => $this->name,
            'category' => $this->category,
            'language' => $this->language,
            'parameter_format' => $this->parameter_format,
            'status' => $this->status,
            'rejection_reason' => $this->rejection_reason,
            'external_template_id' => $this->external_template_id,
            'body' => $this->body,
            'variables' => $this->variables ?? [],
            'components' => $this->components ?? [],
            'is_quick_reply' => $this->is_quick_reply,
            'shortcut' => $this->shortcut,
            'last_synced_at' => $this->last_synced_at?->toIso8601String(),
        ];
    }
}
