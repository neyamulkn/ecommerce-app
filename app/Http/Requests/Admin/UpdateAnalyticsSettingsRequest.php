<?php

namespace App\Http\Requests\Admin;

use Illuminate\Foundation\Http\FormRequest;

class UpdateAnalyticsSettingsRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'enabled' => ['required', 'boolean'],
            'google_analytics_measurement_id' => [
                'nullable',
                'required_if:enabled,true',
                'string',
                'max:64',
                'regex:/^G-[A-Z0-9]+$/i',
            ],
        ];
    }

    public function messages(): array
    {
        return [
            'google_analytics_measurement_id.required_if' => 'A GA4 Measurement ID is required when analytics is enabled.',
            'google_analytics_measurement_id.regex' => 'The Measurement ID must use the GA4 format, for example G-XXXXXXXXXX.',
        ];
    }
}
