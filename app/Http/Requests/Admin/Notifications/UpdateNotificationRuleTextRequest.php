<?php

namespace App\Http\Requests\Admin\Notifications;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class UpdateNotificationRuleTextRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'channel' => ['required', Rule::in(['sms', 'whatsapp'])],
            // Empty puts the module's default text back.
            'body' => ['nullable', 'string', 'max:1000'],
            'provider_template' => ['nullable', 'string', 'max:512'],
        ];
    }
}
