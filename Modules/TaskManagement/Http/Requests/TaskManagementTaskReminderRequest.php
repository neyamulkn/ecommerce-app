<?php

namespace Modules\TaskManagement\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class TaskManagementTaskReminderRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'user_id' => ['nullable', 'integer', Rule::exists('users', 'id')->where('user_type', 'admin')],
            'remind_at' => ['required', 'date'],
            'channel' => ['nullable', Rule::in(['database', 'email', 'push'])],
            'status' => ['nullable', Rule::in(['pending', 'sent', 'skipped', 'failed'])],
            'description' => ['nullable', 'string', 'max:1000'],
            'metadata' => ['nullable', 'array'],
        ];
    }
}
