<?php

namespace App\Http\Requests\Admin\Notifications;

use App\Services\Notifications\NotificationRuleService;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class ToggleNotificationRuleRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'channel' => ['required', Rule::in(NotificationRuleService::CHANNELS)],
            'enabled' => ['required', 'boolean'],
        ];
    }
}
