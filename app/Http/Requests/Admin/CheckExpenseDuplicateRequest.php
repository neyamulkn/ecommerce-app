<?php

namespace App\Http\Requests\Admin;

use Illuminate\Foundation\Http\FormRequest;

class CheckExpenseDuplicateRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'source_type' => ['nullable', 'string', 'max:50'],
            'source_id' => ['nullable', 'integer'],
            'supplier_id' => ['nullable', 'integer', 'exists:suppliers,id'],
            'paid_to' => ['required_without:supplier_id', 'nullable', 'string', 'max:255'],
            'reference_no' => ['nullable', 'string', 'max:120'],
            'expense_date' => ['required', 'date'],
            'total_amount' => ['required', 'numeric', 'min:0'],
            'exclude_id' => ['nullable', 'integer', 'exists:expenses,id'],
        ];
    }
}
