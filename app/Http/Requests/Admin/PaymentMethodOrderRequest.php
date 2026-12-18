<?php

namespace App\Http\Requests\Admin;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class PaymentMethodOrderRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'items' => ['required', 'array', 'min:1'],
            'items.*' => [
                'required',
                'integer',
                'distinct',
                Rule::exists('payment_methods', 'id')->whereNull('deleted_at'),
            ],
        ];
    }
}
