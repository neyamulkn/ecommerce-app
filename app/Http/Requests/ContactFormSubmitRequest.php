<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class ContactFormSubmitRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'token' => ['required', 'string', 'max:20000'],
            'values' => ['present', 'array', 'max:30'],
            'values.*' => ['nullable'],
            'website' => ['nullable', 'string', 'max:255'],
            'visitor' => ['nullable', 'array:timezone,language'],
            'visitor.timezone' => ['nullable', 'string', 'max:64'],
            'visitor.language' => ['nullable', 'string', 'max:35'],
        ];
    }
}
