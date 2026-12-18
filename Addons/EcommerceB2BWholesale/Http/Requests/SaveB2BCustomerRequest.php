<?php

namespace Addons\EcommerceB2BWholesale\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class SaveB2BCustomerRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'customer_id' => [$this->isMethod('post') ? 'required' : 'sometimes', 'integer', 'exists:customers,id'],
            'company_name' => ['required', 'string', 'max:255'],
            'customer_group_id' => ['required', 'integer', Rule::exists('b2b_customer_groups', 'id')->where('status', 'active')],
            'payment_term_id' => ['nullable', 'integer', Rule::exists('b2b_payment_terms', 'id')->where('status', 'active')],
            'status' => ['required', Rule::in(['active', 'pending', 'hold'])],
            'credit_limit' => ['nullable', 'numeric', 'min:0', 'max:999999999999.99'],
            'notes' => ['nullable', 'string', 'max:2000'],
        ];
    }
}
