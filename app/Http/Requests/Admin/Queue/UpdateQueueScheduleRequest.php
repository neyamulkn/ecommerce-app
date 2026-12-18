<?php

namespace App\Http\Requests\Admin\Queue;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class UpdateQueueScheduleRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()?->isSuperAdmin() === true;
    }

    public function rules(): array
    {
        return [
            'is_enabled' => ['required', 'boolean'],
            'frequency' => ['required', Rule::in(['hourly', 'daily', 'weekly', 'monthly', 'custom_cron'])],
            'cron_expression' => ['nullable', 'required_if:frequency,custom_cron', 'string', 'max:120'],
            'timezone' => ['required', 'timezone'],
            'run_on_queue' => ['required', 'boolean'],
            'queue_name' => ['nullable', 'string', 'max:120', 'regex:/^[A-Za-z0-9_.:-]+$/'],
            'parameters' => ['nullable', 'array'],
        ];
    }
}
