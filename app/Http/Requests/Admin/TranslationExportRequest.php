<?php

namespace App\Http\Requests\Admin;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class TranslationExportRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'type' => ['nullable', Rule::in(['translated', 'not_translated'])],
            'format' => ['nullable', Rule::in(['xlsx', 'csv'])],
            'languages' => ['sometimes', 'array', 'min:1'],
            'languages.*' => [
                'required',
                'string',
                'distinct',
                Rule::exists('languages', 'code')->where('status', 1),
            ],
        ];
    }

    public function messages(): array
    {
        return [
            'languages.min' => 'Select at least one language.',
            'languages.*.exists' => 'One or more selected languages are no longer active.',
        ];
    }
}
