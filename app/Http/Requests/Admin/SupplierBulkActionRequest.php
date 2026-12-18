<?php

namespace App\Http\Requests\Admin;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class SupplierBulkActionRequest extends FormRequest
{
    public function authorize(): bool
    {
        $permission = $this->input('action') === 'delete'
            ? 'supplier.delete'
            : 'supplier.update';

        return (bool) $this->user()?->hasPermission($permission);
    }

    public function rules(): array
    {
        return [
            'action' => ['required', Rule::in(['change_status', 'delete'])],
            'selection' => ['required', 'array'],
            'selection.mode' => ['required', Rule::in(['ids'])],
            'selection.ids' => ['required', 'array', 'min:1', 'max:500'],
            'selection.ids.*' => ['required', 'integer', 'distinct', 'exists:suppliers,id'],
            'values' => ['sometimes', 'array'],
            'values.status' => [
                Rule::requiredIf($this->input('action') === 'change_status'),
                'nullable',
                Rule::in(['active', 'inactive']),
            ],
        ];
    }
}
