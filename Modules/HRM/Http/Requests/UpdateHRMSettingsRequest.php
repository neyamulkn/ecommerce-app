<?php

namespace Modules\HRM\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class UpdateHRMSettingsRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'settings' => ['required', 'array'],

            'settings.general' => ['nullable', 'array'],
            'settings.general.employee_id_prefix' => ['required', 'string', 'max:10'],
            'settings.general.default_branch_id' => ['nullable', 'integer'],
            'settings.general.weekend_days' => ['required', 'array', 'min:1', 'max:6'],
            'settings.general.weekend_days.*' => ['string', 'in:mon,tue,wed,thu,fri,sat,sun'],

            'settings.employee' => ['nullable', 'array'],
            'settings.employee.default_probation_days' => ['required', 'integer', 'min:0', 'max:365'],
            'settings.employee.default_notice_days' => ['required', 'integer', 'min:0', 'max:365'],

            'settings.attendance' => ['nullable', 'array'],
            'settings.attendance.grace_minutes' => ['required', 'integer', 'min:0', 'max:120'],
            'settings.attendance.half_day_hours' => ['nullable', 'numeric', 'min:0', 'max:12'],
            'settings.attendance.overtime_enabled' => ['required', 'boolean'],

            'settings.leave' => ['nullable', 'array'],
            'settings.leave.approval_flow' => ['required', 'string', 'in:manager_only,hr_only,manager_then_hr'],
            'settings.leave.require_attachment_after_days' => ['required', 'integer', 'min:0', 'max:30'],

            'settings.payroll' => ['nullable', 'array'],
            'settings.payroll.default_frequency' => ['required', 'string', 'in:monthly,weekly,biweekly'],
            'settings.payroll.overtime_rate_multiplier' => ['required', 'numeric', 'min:1', 'max:5'],
            'settings.payroll.deduct_half_days' => ['required', 'boolean'],
            'settings.payroll.auto_create_expense' => ['required', 'boolean'],
            'settings.payroll.auto_generate_drafts' => ['required', 'boolean'],

            'settings.notifications' => ['nullable', 'array'],
            'settings.notifications.probation_expiry_days_before' => ['required', 'integer', 'min:0', 'max:60'],
            'settings.notifications.contract_expiry_days_before' => ['required', 'integer', 'min:0', 'max:60'],
            'settings.notifications.document_expiry_days_before' => ['required', 'integer', 'min:0', 'max:60'],
        ];
    }
}
