<?php

namespace App\Http\Requests\Admin;

use Illuminate\Foundation\Http\FormRequest;

class BuilderTemplateLocaleRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'locale' => ['nullable', 'string', 'regex:/^[A-Za-z0-9_-]{2,10}$/'],
        ];
    }

    public function locale(): string
    {
        return (string) ($this->validated('locale') ?: defaultLang());
    }
}
