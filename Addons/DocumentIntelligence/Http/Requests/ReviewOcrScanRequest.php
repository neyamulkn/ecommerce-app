<?php

namespace Addons\DocumentIntelligence\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class ReviewOcrScanRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'reviewed_data' => ['required', 'array'],
        ];
    }
}
