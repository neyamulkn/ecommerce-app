<?php

namespace Modules\MultiVendor\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class SaveSellerStaffRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        $creating = $this->route('membership') === null;

        return [
            'name' => [Rule::requiredIf($creating), 'nullable', 'string', 'max:120'],
            'email' => [Rule::requiredIf($creating), 'nullable', 'email', 'max:190'],
            'password' => ['nullable', 'string', 'min:8', 'max:72'],
            'role_id' => ['required', 'integer', 'exists:roles,id'],
            'job_title' => ['nullable', 'string', 'max:120'],
            'status' => ['sometimes', Rule::in(['active', 'inactive'])],
        ];
    }
}
