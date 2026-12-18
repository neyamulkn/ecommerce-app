<?php

namespace App\Http\Requests\Admin;

use Illuminate\Foundation\Http\FormRequest;

class ExtendQuotationRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return ['expiry_date' => ['required', 'date', 'after_or_equal:'.now(business_timezone())->toDateString()]];
    }
}
