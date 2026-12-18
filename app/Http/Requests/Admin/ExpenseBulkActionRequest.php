<?php

namespace App\Http\Requests\Admin;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class ExpenseBulkActionRequest extends FormRequest
{
    public function authorize(): bool
    {
        $permission = match ($this->input('action')) {
            'approve' => 'expenses-approve',
            'cancel' => 'expenses-cancel',
            'delete' => 'expenses-delete',
            default => null,
        };

        return $permission !== null && (bool) $this->user()?->hasPermission($permission);
    }

    public function rules(): array
    {
        return [
            'action' => ['required', Rule::in(['approve', 'cancel', 'delete'])],
            'selection' => ['required', 'array'],
            'selection.mode' => ['required', Rule::in(['ids'])],
            'selection.ids' => ['required', 'array', 'min:1', 'max:500'],
            'selection.ids.*' => ['required', 'integer', 'distinct', 'exists:expenses,id'],
            'values' => ['sometimes', 'array'],
            'values.reason' => [
                Rule::requiredIf($this->input('action') === 'cancel'),
                'nullable',
                'string',
                'max:500',
            ],
        ];
    }
}
