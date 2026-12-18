<?php

namespace App\Http\Resources\Admin\Queue;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class QueueFeatureSettingResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'feature_key' => $this->feature_key,
            'feature_name' => $this->feature_name,
            'module_slug' => $this->module_slug,
            'job_class' => $this->job_class,
            'is_enabled' => $this->is_enabled,
            'run_async' => $this->run_async,
            'queue_connection' => $this->queue_connection,
            'queue_name' => $this->queue_name,
            'priority' => $this->priority,
            'tries' => $this->tries,
            'timeout' => $this->timeout,
            'delay_seconds' => $this->delay_seconds,
            'max_exceptions' => $this->max_exceptions,
            'backoff_seconds' => $this->backoff_seconds,
            'notes' => $this->notes,
            'updated_at' => $this->updated_at,
        ];
    }
}
