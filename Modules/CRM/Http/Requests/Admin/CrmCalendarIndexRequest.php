<?php

namespace Modules\CRM\Http\Requests\Admin;

use Illuminate\Foundation\Http\FormRequest;

class CrmCalendarIndexRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'month' => ['required', 'date_format:Y-m'],
        ];
    }
}
