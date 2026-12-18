<?php

namespace Modules\CRM\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;
use Illuminate\Support\Facades\Storage;

class CrmRecordResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        $data = parent::toArray($request);

        if ($this->resource->relationLoaded('uploadedBy')) {
            $data['uploader'] = $this->uploadedBy?->only(['id', 'name']);
            $data['uploaded_by'] = $this->resource->getAttribute('uploaded_by');
        }

        foreach (['created_at', 'updated_at', 'deleted_at', 'follow_up_at', 'next_follow_up_at', 'start_at', 'deadline_at', 'completed_at', 'remind_at', 'occurred_at', 'converted_at', 'lost_at', 'date_of_birth', 'last_activity_at', 'last_order_at', 'expected_closing_date', 'last_contacted_at', 'valid_until', 'sent_at', 'accepted_at', 'rejected_at'] as $field) {
            if ($this->{$field} ?? null) {
                $data[$field] = $this->{$field}->toISOString();
            }
        }

        if (($data['path'] ?? null) && ($data['disk'] ?? null)) {
            $data['url'] = Storage::disk($data['disk'])->url($data['path']);
        }

        return $data;
    }
}
