<?php

namespace Addons\GoogleSheets\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class ListGoogleSheetConnectionRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'search' => ['nullable', 'string', 'max:100'],
            'status' => ['nullable', 'in:active,inactive'],
            'per_page' => ['nullable', 'integer', 'min:5', 'max:50'],
            'cursor' => ['nullable', 'string'],
        ];
    }
}
