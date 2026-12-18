<?php

namespace App\Http\Requests\Installation;

use Illuminate\Foundation\Http\FormRequest;

class ActivateRuntimeRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'access_code' => ['required', 'string', 'min:8', 'max:190'],
            'customer_email' => ['nullable', 'email:rfc', 'max:190'],
            'browser_timezone' => ['nullable', 'string', 'max:100'],
            'browser_language' => ['nullable', 'string', 'max:35'],
        ];
    }
}
