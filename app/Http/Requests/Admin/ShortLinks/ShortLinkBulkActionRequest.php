<?php

namespace App\Http\Requests\Admin\ShortLinks;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class ShortLinkBulkActionRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'action' => ['required', Rule::in(['change_status', 'delete'])],
            'selection' => ['required', 'array'],
            'selection.mode' => ['required', Rule::in(['ids'])],
            'selection.ids' => ['required', 'array', 'min:1', 'max:500'],
            'selection.ids.*' => ['required', 'integer', 'distinct', 'exists:short_links,id'],
            'values' => ['sometimes', 'array'],
            'values.is_active' => [
                Rule::requiredIf($this->input('action') === 'change_status'),
                'nullable',
                'boolean',
            ],
        ];
    }
}
