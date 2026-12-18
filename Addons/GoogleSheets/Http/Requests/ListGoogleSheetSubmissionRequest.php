<?php

namespace Addons\GoogleSheets\Http\Requests;

use Addons\GoogleSheets\Models\GoogleSheetSubmission;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class ListGoogleSheetSubmissionRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'connection_id' => ['nullable', 'integer'],
            'status' => ['nullable', Rule::in(GoogleSheetSubmission::STATUSES)],
            'search' => ['nullable', 'string', 'max:100'],
            'per_page' => ['nullable', 'integer', 'min:5', 'max:50'],
            'cursor' => ['nullable', 'string'],
        ];
    }
}
