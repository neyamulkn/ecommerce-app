<?php

namespace App\Http\Requests\Admin;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class ConvertProposalRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'quotation_date' => ['required', 'date'],
            'expiry_date' => ['required', 'date', 'after_or_equal:quotation_date'],
            'action' => ['required', Rule::in(['draft', 'issue'])],
        ];
    }
}
