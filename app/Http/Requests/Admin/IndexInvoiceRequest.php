<?php

namespace App\Http\Requests\Admin;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class IndexInvoiceRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'search' => ['nullable', 'string', 'max:255'],
            'invoice_no' => ['nullable', 'string', 'max:120'],
            'order_number' => ['nullable', 'string', 'max:120'],
            'customer_name' => ['nullable', 'string', 'max:255'],
            'customer_phone' => ['nullable', 'string', 'max:50'],
            'source_type' => ['nullable', 'string', 'max:50'],
            'module_key' => ['nullable', 'string', 'max:50'],
            'payment_status' => ['nullable', Rule::in(['unpaid', 'partial', 'paid', 'overdue'])],
            'status' => ['nullable', Rule::in(['active', 'has_payment', 'outstanding', 'draft', 'sent', 'unpaid', 'partial', 'paid', 'overdue', 'cancelled', 'void'])],
            'date_from' => ['nullable', 'date'],
            'date_to' => ['nullable', 'date'],
            'issue_date_from' => ['nullable', 'date'],
            'issue_date_to' => ['nullable', 'date'],
            'due_date' => ['nullable', 'date'],
            'due_date_from' => ['nullable', 'date'],
            'due_date_to' => ['nullable', 'date'],
            'payment_date' => ['nullable', 'date'],
            'created_by' => ['nullable', 'string', 'max:255'],
            'per_page' => ['nullable', 'integer', 'min:1', 'max:100'],
            'page' => ['nullable', 'integer', 'min:1'],
            'include_summary' => ['nullable', 'boolean'],
        ];
    }
}
