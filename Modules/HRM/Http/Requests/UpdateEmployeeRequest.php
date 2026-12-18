<?php

namespace Modules\HRM\Http\Requests;

use App\Support\PaymentMethodDetails;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;
use Modules\HRM\Models\EmploymentType;

class UpdateEmployeeRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    protected function prepareForValidation(): void
    {
        if ($this->boolean('allowances_submitted') && ! $this->has('allowances')) {
            $this->merge(['allowances' => []]);
        }

        if ($this->input('staff_access_mode') === 'create'
            && ! $this->filled('staff_email')
            && $this->filled('personal_email')) {
            $this->merge(['staff_email' => $this->input('personal_email')]);
        }
    }

    public function rules(): array
    {
        $employeeId = $this->route('employee')?->id;

        return [
            // A. Basic information
            'name' => 'sometimes|required|string|max:190',
            'photo' => 'nullable|image|mimes:jpg,jpeg,png,webp|max:2048',
            'remove_photo' => 'nullable|boolean',
            'phone' => 'nullable|string|max:30',
            'personal_email' => 'nullable|email|max:190',
            'date_of_birth' => 'nullable|date',
            'gender' => 'nullable|string|max:30',
            'nationality' => 'nullable|string|max:100',
            'blood_group' => 'nullable|string|max:10',
            'marital_status' => 'nullable|string|max:30',

            // B. Employment information
            'department_id' => 'nullable|exists:hrm_departments,id',
            'designation_id' => 'nullable|exists:hrm_designations,id',
            'branch_id' => 'nullable|exists:hrm_branches,id',
            'reporting_manager_id' => ['nullable', 'exists:hrm_employees,id', Rule::notIn([$employeeId])],
            'employment_type_id' => 'nullable|exists:hrm_employment_types,id',
            'joining_date' => 'sometimes|required|date',
            'probation_end_date' => ['nullable', 'date', 'after_or_equal:joining_date', Rule::prohibitedIf(fn (): bool => ! $this->employmentTypeAllows('has_probation_period'))],
            'contract_end_date' => ['nullable', 'date', 'after_or_equal:joining_date', Rule::prohibitedIf(fn (): bool => ! $this->employmentTypeAllows('has_contract_end_date'))],
            'shift_id' => 'nullable|exists:hrm_shifts,id',
            'work_mode' => 'sometimes|required|in:on_site,remote,hybrid',
            'status' => 'sometimes|required|in:active,probation,on_notice,resigned,terminated,inactive',

            // C. Contact & emergency
            'present_address' => 'nullable|string|max:1000',
            'present_country_id' => 'nullable|integer',
            'present_country' => 'nullable|string|max:190',
            'present_state' => 'nullable|string|max:190',
            'present_city' => 'nullable|string|max:190',
            'present_postal_code' => 'nullable|string|max:30',
            'same_address' => 'sometimes|boolean',
            'permanent_address' => 'nullable|string|max:1000',
            'permanent_country_id' => 'nullable|integer',
            'permanent_country' => 'nullable|string|max:190',
            'permanent_state' => 'nullable|string|max:190',
            'permanent_city' => 'nullable|string|max:190',
            'permanent_postal_code' => 'nullable|string|max:30',
            'emergency_contact_name' => 'nullable|string|max:190',
            'emergency_relationship' => 'nullable|string|max:100',
            'emergency_phone' => 'nullable|string|max:30',
            'emergency_whatsapp' => 'nullable|string|max:30',
            'emergency_address' => 'nullable|string|max:1000',
            'emergency_notes' => 'nullable|string|max:2000',

            // D. Salary information
            'salary_grade_id' => 'nullable|exists:hrm_salary_grades,id',
            'basic_salary' => 'nullable|numeric|min:0',
            'allowances' => 'sometimes|array',
            'allowances.*.name' => 'required_with:allowances|string|max:100',
            'allowances.*.amount' => 'required_with:allowances|numeric|min:0',
            'allowances.*.type' => 'required_with:allowances|in:fixed,percentage',
            'gross_salary' => 'nullable|numeric|min:0',
            'payment_frequency' => 'sometimes|required|in:monthly,biweekly,weekly',
            'salary_payment_method' => [
                Rule::requiredIf(fn (): bool => (float) $this->input('basic_salary', 0) > 0 || (float) $this->input('gross_salary', 0) > 0),
                'nullable',
                PaymentMethodDetails::allowedRule('payout_profile'),
            ],
            'salary_payment_details' => 'nullable|array',
            'salary_payment_details.primary_info' => [
                Rule::requiredIf(fn (): bool => $this->filled('salary_payment_method') && PaymentMethodDetails::type($this->input('salary_payment_method')) !== 'cash'),
                'nullable', 'string', 'max:500',
            ],
            'salary_payment_details.secondary_info' => [
                Rule::requiredIf(fn (): bool => $this->filled('salary_payment_method') && PaymentMethodDetails::type($this->input('salary_payment_method')) !== 'cash'),
                'nullable', 'string', 'max:1000',
            ],

            // E. Staff access
            'staff_access_mode' => 'sometimes|required|in:none,link,create',
            'staff_user_id' => [
                'required_if:staff_access_mode,link',
                Rule::exists('users', 'id')->where('user_type', 'admin'),
                Rule::unique('hrm_employees', 'user_id')->ignore($employeeId),
            ],
            'staff_email' => 'required_if:staff_access_mode,create|nullable|email|unique:users,email',
            'staff_password' => 'required_if:staff_access_mode,create|nullable|string|min:8',
            'staff_role_ids' => 'required_if:staff_access_mode,create|array',
            'staff_role_ids.*' => 'exists:roles,id',
        ];
    }

    private function employmentTypeAllows(string $capability): bool
    {
        if (! $this->filled('employment_type_id')) {
            return false;
        }

        return (bool) EmploymentType::query()
            ->whereKey($this->input('employment_type_id'))
            ->value($capability);
    }
}
