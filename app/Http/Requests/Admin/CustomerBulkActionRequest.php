<?php

namespace App\Http\Requests\Admin;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class CustomerBulkActionRequest extends FormRequest
{
    public function authorize(): bool
    {
        $permission = $this->input('action') === 'delete'
            ? 'customers-delete'
            : 'customers-edit';

        return (bool) $this->user()?->hasPermission($permission);
    }

    public function rules(): array
    {
        return [
            'action' => ['required', Rule::in(['change_status', 'delete'])],
            'selection' => ['required', 'array'],
            'selection.mode' => ['required', Rule::in(['ids'])],
            'selection.ids' => ['required', 'array', 'min:1', 'max:500'],
            'selection.ids.*' => ['required', 'integer', 'distinct', 'exists:customers,id'],
            'values' => ['sometimes', 'array'],
            'values.status' => [
                Rule::requiredIf($this->input('action') === 'change_status'),
                'nullable',
                Rule::in(['active', 'pending', 'inactive', 'blocked']),
            ],
        ];
    }

    public function messages(): array
    {
        return [
            'selection.ids.max' => 'You can update up to 500 customers at a time.',
            'selection.ids.*.exists' => 'One or more selected customers no longer exist. Refresh the list and try again.',
        ];
    }
}
