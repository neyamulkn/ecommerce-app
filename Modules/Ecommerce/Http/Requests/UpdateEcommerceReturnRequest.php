<?php

namespace Modules\Ecommerce\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class UpdateEcommerceReturnRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'status' => ['required', Rule::in(['approved', 'rejected', 'received'])],
            'admin_note' => [Rule::requiredIf($this->input('status') === 'rejected'), 'nullable', 'string', 'max:1000'],
            'items' => [Rule::requiredIf($this->input('status') === 'received'), 'array'],
            'items.*.return_item_id' => ['required', 'integer', 'distinct'],
            'items.*.condition' => ['required', Rule::in(['sellable', 'damaged'])],
            'items.*.restock' => ['required', 'boolean'],
        ];
    }
}
