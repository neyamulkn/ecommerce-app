<?php

namespace App\Http\Requests\Admin\Communication;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class StoreCommunicationProviderTemplateRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'account_id' => [
                'required',
                'integer',
                Rule::exists('communication_accounts', 'id')
                    ->where('channel', 'whatsapp')
                    ->whereNull('deleted_at'),
            ],
            'name' => ['required', 'string', 'max:191', 'regex:/^[a-z0-9_]+$/'],
            'category' => ['required', Rule::in(['marketing', 'utility', 'authentication'])],
            'language' => ['required', 'string', 'max:20', 'regex:/^[a-z]{2,3}(?:_[A-Z]{2})?$/'],
            'parameter_format' => ['nullable', Rule::in(['named', 'positional'])],
            'body' => ['nullable', 'required_unless:category,authentication', 'string', 'max:1024'],
            'footer' => ['nullable', 'string', 'max:60'],
            'body_examples' => ['nullable', 'array', 'max:20'],
            'body_examples.*' => ['nullable', 'string', 'max:160'],
            'add_security_recommendation' => ['nullable', 'boolean'],
            'code_expiration_minutes' => [
                'nullable',
                'required_if:category,authentication',
                'integer',
                'between:1,90',
            ],
        ];
    }

    public function messages(): array
    {
        return [
            'name.regex' => 'Template names may only contain lowercase letters, numbers, and underscores.',
            'language.regex' => 'Use a Meta language code such as en_US.',
        ];
    }
}
