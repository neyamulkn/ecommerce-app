<?php

namespace Modules\HRM\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;
use Modules\HRM\Services\EmployeeCsvService;

class EmployeeImportTemplateRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'format' => ['sometimes', Rule::in(['csv', 'xlsx'])],
            'columns' => ['sometimes', 'array'],
            'columns.*' => [Rule::in(array_keys(EmployeeCsvService::FIELDS))],
        ];
    }
}
