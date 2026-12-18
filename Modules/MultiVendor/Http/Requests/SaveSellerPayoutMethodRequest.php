<?php

namespace Modules\MultiVendor\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class SaveSellerPayoutMethodRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'method_type' => ['required', Rule::in(['bank', 'mobile_wallet', 'other'])],
            'label' => ['required', 'string', 'max:100'],
            'account_name' => ['required', 'string', 'max:150'],
            'details' => ['required', 'array'],
            'details.account_number' => ['required', 'string', 'max:100'],
            'details.provider' => ['nullable', 'string', 'max:100'],
            'details.bank_name' => ['nullable', 'string', 'max:150'],
            'details.branch_name' => ['nullable', 'string', 'max:150'],
            'details.routing_number' => ['nullable', 'string', 'max:100'],
            'is_default' => ['required', 'boolean'],
        ];
    }
}
