<?php

namespace App\Http\Requests\Admin\Communication;

use Illuminate\Foundation\Http\FormRequest;

class SendTestSmsRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    protected function prepareForValidation(): void
    {
        $this->merge(['phone' => preg_replace('/[\s().-]+/', '', (string) $this->input('phone'))]);
    }

    public function rules(): array
    {
        return ['phone' => ['required', 'string', 'regex:/^\+[1-9][0-9]{6,14}$/']];
    }

    public function messages(): array
    {
        return ['phone.regex' => 'Enter the number in international format, for example +14155550123.'];
    }
}
