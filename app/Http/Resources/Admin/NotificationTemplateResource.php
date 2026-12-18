<?php

namespace App\Http\Resources\Admin;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class NotificationTemplateResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        $email = $this->resource->relationLoaded('emailVariant') ? $this->emailVariant : null;

        return [
            'id' => $this->id,
            'key' => $this->key,
            'module' => $this->module,
            'name' => $this->name,
            'description' => $this->description,
            'subject' => $email?->subject,
            'body' => $email?->body,
            'default_subject' => $email?->default_subject,
            'default_body' => $email?->default_body,
            'variables' => $this->variables ?? [],
            'updated_at' => $this->updated_at?->toIso8601String(),
        ];
    }
}
