<?php

namespace Modules\Ecommerce\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class BulkEcommerceProductRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'ids' => ['required', 'array', 'min:1', 'max:100'],
            'ids.*' => ['required', 'integer', 'distinct', 'exists:ecommerce_products,id'],
            'status' => [
                Rule::requiredIf($this->routeIs('ecommerce.products.bulk-status')),
                'nullable',
                Rule::in(['draft', 'published', 'scheduled', 'archived']),
            ],
        ];
    }
}
