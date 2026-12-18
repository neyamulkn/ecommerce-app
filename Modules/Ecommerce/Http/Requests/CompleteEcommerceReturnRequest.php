<?php

namespace Modules\Ecommerce\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class CompleteEcommerceReturnRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'refund' => ['required', 'boolean'],
            'admin_note' => ['nullable', 'string', 'max:1000'],
        ];
    }
}
