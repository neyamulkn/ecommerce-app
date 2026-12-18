<?php

namespace Modules\HRM\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Validator;
use Modules\HRM\Models\Designation;

class TransferEmployeeRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'type' => 'required|in:transfer,promotion',
            'to_department_id' => 'nullable|exists:hrm_departments,id',
            'to_designation_id' => 'nullable|exists:hrm_designations,id',
            'effective_date' => 'required|date',
            'reason' => 'nullable|string|max:1000',
        ];
    }

    public function after(): array
    {
        return [
            function (Validator $validator): void {
                if ($validator->errors()->isNotEmpty()) {
                    return;
                }

                $employee = $this->route('employee');
                $targetDepartmentId = $this->exists('to_department_id')
                    ? $this->integer('to_department_id') ?: null
                    : $employee?->department_id;
                $targetDesignationId = $this->exists('to_designation_id')
                    ? $this->integer('to_designation_id') ?: null
                    : $employee?->designation_id;

                if ((int) $targetDepartmentId === (int) $employee?->department_id
                    && (int) $targetDesignationId === (int) $employee?->designation_id) {
                    $validator->errors()->add(
                        'to_department_id',
                        'Choose a different department or designation before saving.',
                    );

                    return;
                }

                if (! $targetDesignationId) {
                    return;
                }

                $designation = Designation::query()->find($targetDesignationId);

                if (! $designation?->department_id) {
                    return;
                }

                if (! $targetDepartmentId) {
                    $validator->errors()->add(
                        'to_department_id',
                        'Select the department that owns the chosen designation.',
                    );

                    return;
                }

                if ((int) $designation->department_id !== (int) $targetDepartmentId) {
                    $validator->errors()->add(
                        'to_designation_id',
                        'The selected designation does not belong to the target department.',
                    );
                }
            },
        ];
    }
}
