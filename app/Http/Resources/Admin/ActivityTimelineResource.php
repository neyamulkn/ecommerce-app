<?php

namespace App\Http\Resources\Admin;

use App\Models\ActivityTimeline;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class ActivityTimelineResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        $user = $this->relationLoaded('user') ? $this->user : null;

        return [
            'id' => $this->id,
            'module_key' => $this->module_key,
            'subject_type' => $this->subject_type,
            'subject_id' => $this->subject_id,
            'applicant_id' => $this->applicant_id,
            'user_id' => $this->user_id,
            'actor_type' => $this->actor_type,
            'actor_name' => $this->actor_name,
            'actor_role' => $this->actor_role,
            'request_id' => $this->request_id,
            'severity' => $this->severity,
            'is_audit_event' => $this->is_audit_event,
            'group' => $this->group,
            'type' => $this->type,
            'key' => $this->key,
            'event_key' => $this->event_key,
            'title' => $this->title,
            'description' => $this->description,
            'data' => $this->data ?? [],
            'old_values' => $this->old_values ?? [],
            'new_values' => $this->new_values ?? [],
            'icon' => $this->icon,
            'color' => $this->color,
            'visibility' => $this->visibility,
            'ip_address' => $this->ip_address,
            'user_agent' => $this->user_agent,
            'causer' => $user?->name,
            'actor' => $this->actor_name ?? $user?->name ?? ($this->visibility === ActivityTimeline::VISIBILITY_CUSTOMER ? 'Customer' : 'System'),
            'user' => $this->whenLoaded('user', fn () => $this->user ? [
                'id' => $this->user->id,
                'name' => $this->user->name,
                'roles' => $this->user->relationLoaded('roles') ? $this->user->roles->pluck('name')->values() : [],
            ] : null),
            'created_at' => $this->created_at?->toIso8601String(),
        ];
    }
}
