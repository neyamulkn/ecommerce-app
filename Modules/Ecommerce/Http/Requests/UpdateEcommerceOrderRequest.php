<?php

namespace Modules\Ecommerce\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class UpdateEcommerceOrderRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'order_status' => ['required', Rule::in(['pending', 'confirmed', 'completed', 'cancelled'])],
            'note' => ['nullable', 'string', 'max:500', 'required_if:order_status,cancelled'],
        ];
    }
}
