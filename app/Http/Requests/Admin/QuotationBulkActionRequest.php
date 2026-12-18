<?php

namespace App\Http\Requests\Admin;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class QuotationBulkActionRequest extends FormRequest
{
    public function authorize(): bool
    {
        $permission = $this->input('action') === 'delete'
            ? 'quotations-delete'
            : 'quotations-edit';

        return (bool) $this->user()?->hasPermission($permission);
    }

    public function rules(): array
    {
        return [
            'action' => ['required', Rule::in(['cancel', 'delete'])],
            'selection' => ['required', 'array'],
            'selection.mode' => ['required', Rule::in(['ids'])],
            'selection.ids' => ['required', 'array', 'min:1', 'max:500'],
            'selection.ids.*' => ['required', 'integer', 'distinct', Rule::exists('sales_documents', 'id')->where('document_type', 'quotation')],
            'values' => ['sometimes', 'array'],
            'values.reason' => [
                Rule::requiredIf($this->input('action') === 'cancel'),
                'nullable',
                'string',
                'max:1000',
            ],
        ];
    }
}
