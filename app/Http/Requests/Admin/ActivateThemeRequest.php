<?php

namespace App\Http\Requests\Admin;

use App\Services\Theme\ThemeRegistryService;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class ActivateThemeRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'theme' => ['required', 'string', Rule::in(app(ThemeRegistryService::class)->keys())],
            'include_demo' => ['sometimes', 'boolean'],
        ];
    }
}
