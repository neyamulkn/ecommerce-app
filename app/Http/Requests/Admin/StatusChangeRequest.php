<?php

namespace App\Http\Requests\Admin;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class StatusChangeRequest extends FormRequest
{
    public function authorize(): bool
    {
        $permission = match ($this->input('table')) {
            'pages' => 'page-status',
            'languages' => 'languages-status',
            default => null,
        };

        return $permission !== null && (bool) $this->user()?->hasPermission($permission);
    }

    public function rules(): array
    {
        return [
            'table' => ['required', Rule::in(['pages', 'languages'])],
            'id' => ['required', 'integer', 'min:1'],
            'status' => ['required', 'boolean'],
            'field' => ['nullable', Rule::in(['status'])],
        ];
    }
}
