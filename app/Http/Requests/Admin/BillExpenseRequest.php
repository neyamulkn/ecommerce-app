<?php

namespace App\Http\Requests\Admin;

use Illuminate\Foundation\Http\FormRequest;

class BillExpenseRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()?->hasPermission('expenses')
            && $this->user()->hasPermission($this->filled('invoice_id') ? 'invoices-edit' : 'invoices-create');
    }

    public function rules(): array
    {
        return ['invoice_id' => ['nullable', 'integer', 'min:1', 'exists:invoices,id']];
    }
}
