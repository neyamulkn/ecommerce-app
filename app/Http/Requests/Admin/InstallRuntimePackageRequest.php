<?php

namespace App\Http\Requests\Admin;

use Illuminate\Foundation\Http\FormRequest;

class InstallRuntimePackageRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    /**
     * @return array<string, array<int, string>>
     */
    public function rules(): array
    {
        return [
            'action' => ['sometimes', 'string', 'in:install,update'],
            'version' => ['required', 'string', 'max:50', 'regex:/^[vV]?\d+(?:\.\d+){1,3}(?:[-+][0-9A-Za-z.-]+)?$/'],
            'include_demo_data' => ['sometimes', 'boolean'],
        ];
    }
}
