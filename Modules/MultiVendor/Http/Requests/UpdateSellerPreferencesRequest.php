<?php

namespace Modules\MultiVendor\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class UpdateSellerPreferencesRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'timezone' => ['sometimes', 'nullable', 'timezone:all'],
            'accepts_cod' => ['sometimes', 'boolean'],
        ];
    }
}
