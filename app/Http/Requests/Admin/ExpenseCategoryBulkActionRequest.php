<?php

namespace App\Http\Requests\Admin;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class ExpenseCategoryBulkActionRequest extends FormRequest
{
    public function authorize(): bool
    {
        $permission = match ($this->input('action')) {
            'status' => 'expense-categories-edit',
            'delete' => 'expense-categories-delete',
            default => null,
        };

        return $permission !== null && (bool) $this->user()?->hasPermission($permission);
    }

    public function rules(): array
    {
        return [
            'action' => ['required', Rule::in(['status', 'delete'])],
            'selection' => ['required', 'array'],
            'selection.mode' => ['required', Rule::in(['ids'])],
            'selection.ids' => ['required', 'array', 'min:1', 'max:500'],
            'selection.ids.*' => ['required', 'integer', 'distinct', Rule::exists('expense_categories', 'id')->where('is_other', false)->whereNull('deleted_at')],
            'values' => ['sometimes', 'array'],
            'values.status' => ['required_if:action,status', Rule::in(['active', 'inactive'])],
        ];
    }
}
