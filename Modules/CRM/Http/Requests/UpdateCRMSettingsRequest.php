<?php

namespace Modules\CRM\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class UpdateCRMSettingsRequest extends FormRequest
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
            'settings.general.default_lead_status' => [
                'required', 'string', 'max:50',
                Rule::exists('crm_pipeline_stages', 'key')->where(fn ($query) => $query
                    ->where('entity_type', 'lead')
                    ->where('is_won', false)
                    ->where('is_lost', false)
                    ->whereNotIn('key', ['converted', 'won', 'lost'])
                    ->whereNull('deleted_at')),
            ],
            'settings.automation' => ['nullable', 'array'],
            'settings.automation.auto_assignment_enabled' => ['required', 'boolean'],
            'settings.automation.eligible_staff_ids' => ['present', 'array'],
            'settings.automation.eligible_staff_ids.*' => ['integer', 'distinct', 'exists:users,id'],
            'settings.automation.contact_form_leads_enabled' => ['required', 'boolean'],
            'settings.automation.contact_form_follow_up_hours' => ['required', 'integer', 'min:0', 'max:720'],
            'settings.automation.first_response_alert_minutes' => ['sometimes', 'integer', 'min:0', 'max:10080'],
            'settings.sales_automation' => ['nullable', 'array'],
            'settings.sales_automation.sent_stage' => ['nullable', 'string', 'max:50'],
            'settings.sales_automation.viewed_stage' => ['nullable', 'string', 'max:50'],
            'settings.sales_automation.accepted_stage' => ['nullable', 'string', 'max:50'],
            'settings.sales_automation.rejected_stage' => ['nullable', 'string', 'max:50'],
            'settings.sales_automation.expired_stage' => ['nullable', 'string', 'max:50'],
            'settings.sales_automation.recovery_follow_up_hours' => ['sometimes', 'integer', 'min:0', 'max:720'],
            'settings.sales_automation.won_trigger' =>['sometimes', 'string', Rule::in(['payment', 'accepted', 'manual'])],
            'settings.notifications' => ['nullable', 'array'],
            'settings.notifications.follow_up_reminders_enabled' => ['required', 'boolean'],
            'settings.notifications.follow_up_reminder_offset_minutes' => ['required', 'integer', 'min:1', 'max:10080'],
            'settings.notifications.follow_up_reminder_channels' => ['present', 'array'],
            'settings.notifications.follow_up_reminder_channels.*' => ['string', 'distinct', Rule::in(['email', 'sms'])],
            'settings.follow_up' => ['nullable', 'array'],
            'settings.follow_up.upcoming_days' => ['nullable', 'integer', 'min:1'],
        ];
    }

    public function messages(): array
    {
        return [
            'settings.general.default_lead_status.exists' => 'Select an available lead pipeline stage as the default status.',
        ];
    }

    public function attributes(): array
    {
        return [
            'settings.follow_up.upcoming_days' => 'Upcoming Follow-up Days',
        ];
    }
}
