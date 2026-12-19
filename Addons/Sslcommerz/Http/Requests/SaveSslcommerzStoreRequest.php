<?php

namespace Addons\Sslcommerz\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class SaveSslcommerzStoreRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'store_id' => ['required', 'string', 'max:100'],
            'store_password' => ['required', 'string', 'max:255'],
            'mode' => ['required', Rule::in(['sandbox', 'live'])],
        ];
    }
}
