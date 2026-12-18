<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class SettingOptionRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        $option = $this->route('option');
        $module = $this->input('module', $option?->module);
        $group = $this->input('group', $option?->group);

        return [
            'module' => [$option ? 'sometimes' : 'required', 'string', 'max:80'],
            'group' => [$option ? 'sometimes' : 'required', 'string', 'max:80'],
            'key' => [
                'nullable',
                'string',
                'max:100',
                Rule::unique('setting_options', 'key')
                    ->where(fn ($query) => $query
                        ->where('module', $module)
                        ->where('group', $group))
                    ->ignore($option?->id),
            ],
            'name' => ['required', 'string', 'max:190'],
            'color' => ['nullable', 'regex:/^#[0-9a-fA-F]{6}$/'],
            'icon' => ['nullable', 'string', 'max:20'],
            'is_default' => ['nullable', 'boolean'],
            'is_active' => ['nullable', 'boolean'],
            'sort_order' => ['nullable', 'integer', 'min:0', 'max:10000'],
            'metadata' => ['nullable', 'array'],
        ];
    }
}
