<?php

namespace Modules\Marketing\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class UpdateMarketingSettingsRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'settings' => ['required', 'array'],
            'settings.general.items_per_page' => ['required', 'integer', 'min:10', 'max:100'],
            'settings.sending.daily_frequency_limit' => ['required', 'integer', 'min:1', 'max:20'],
            'settings.sending.operating_days' => ['required', 'array', 'min:1', 'max:7'],
            'settings.sending.operating_days.*' => ['required', 'integer', 'between:1,7', 'distinct'],
            'settings.sending.sending_hours_enabled' => ['required', 'boolean'],
            'settings.sending.sending_hours_start' => ['required', 'date_format:H:i'],
            'settings.sending.sending_hours_end' => [
                'required',
                'date_format:H:i',
                'different:settings.sending.sending_hours_start',
            ],
            'settings.tracking.email_opens_enabled' => ['required', 'boolean'],
            'settings.tracking.link_clicks_enabled' => ['required', 'boolean'],
            'settings.email.unsubscribe_enabled' => ['required', 'boolean'],
            'settings.email.unsubscribe_message' => [
                'nullable',
                'required_if:settings.email.unsubscribe_enabled,true',
                'string',
                'max:200',
            ],
            'settings.email.unsubscribe_link_label' => [
                'nullable',
                'required_if:settings.email.unsubscribe_enabled,true',
                'string',
                'max:60',
            ],
        ];
    }
}
