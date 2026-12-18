<?php

namespace App\Http\Requests\Admin\Queue;

use App\Models\QueueGlobalSetting;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class UpdateQueueGlobalSettingRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()?->isSuperAdmin() === true;
    }

    public function rules(): array
    {
        return [
            'is_enabled' => ['required', 'boolean'],
            'default_connection' => ['required', Rule::in(['database', 'redis', 'sqs', 'sync'])],
            'default_queue' => ['required', 'string', 'max:120', 'regex:/^[A-Za-z0-9_.:-]+$/'],
            'async_enabled' => ['required', 'boolean'],
            'worker_method' => ['sometimes', Rule::in(QueueGlobalSetting::WORKER_METHODS)],
            'default_tries' => ['required', 'integer', 'min:1', 'max:255'],
            'default_timeout' => ['required', 'integer', 'min:1', 'max:86400'],
            'default_delay_seconds' => ['required', 'integer', 'min:0', 'max:86400'],
            'failed_job_retention_days' => ['required', 'integer', 'min:1', 'max:365'],
            'job_log_retention_days' => ['required', 'integer', 'min:1', 'max:365'],
            'health_check_enabled' => ['required', 'boolean'],
            'notify_admin_on_failure' => ['required', 'boolean'],
            'maintenance_mode' => ['required', 'boolean'],
            'priority_order' => ['nullable', 'array'],
            'priority_order.*' => ['string', 'max:120', 'regex:/^[A-Za-z0-9_.:-]+$/'],
            'notification_settings' => ['nullable', 'array'],
        ];
    }
}
