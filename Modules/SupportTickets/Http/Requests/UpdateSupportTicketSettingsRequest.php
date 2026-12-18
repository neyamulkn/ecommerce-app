<?php

namespace Modules\SupportTickets\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class UpdateSupportTicketSettingsRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    protected function prepareForValidation(): void
    {
        if (! is_string($this->input('settings'))) {
            return;
        }

        $settings = json_decode($this->input('settings'), true);

        if (is_array($settings)) {
            $this->merge(['settings' => $settings]);
        }
    }

    public function rules(): array
    {
        return [
            'settings' => ['required', 'array'],
            'settings.general.ticket_prefix' => ['required', 'string', 'max:10', 'regex:/^[A-Z0-9-]+$/i'],
            'settings.general.default_priority' => ['required', Rule::in(['low', 'medium', 'high', 'urgent'])],
            'settings.general.auto_close_days' => ['required', 'integer', 'min:1', 'max:365'],
            'settings.general.max_file_mb' => ['required', 'integer', 'min:1', 'max:50'],
            'settings.general.allow_customer_close' => ['required', 'boolean'],
            'settings.customer_portal' => ['required', 'array'],
            'settings.customer_portal.show_agent_name' => ['required', 'boolean'],
            'settings.customer_portal.support_name' => ['required', 'string', 'min:2', 'max:80'],
            'support_avatar' => ['nullable', 'image', 'mimes:jpg,jpeg,png,webp', 'max:2048', 'dimensions:min_width=64,min_height=64,max_width=2000,max_height=2000'],
            'remove_support_avatar' => ['sometimes', 'boolean'],
            'settings.automation.auto_assignment_enabled' => ['required', 'boolean'],
            'settings.automation.eligible_staff_ids' => ['present', 'array'],
            'settings.automation.eligible_staff_ids.*' => ['integer', 'distinct', 'exists:users,id'],
            'settings.automation.set_sla_due_date' => ['required', 'boolean'],
            'settings.automation.start_progress_on_staff_reply' => ['required', 'boolean'],
            'settings.sla' => ['required', 'array'],
            'settings.sla.*.first_response_hours' => ['required', 'integer', 'min:1', 'max:8760'],
            'settings.sla.*.resolution_hours' => ['required', 'integer', 'min:1', 'max:8760'],
            'settings.notifications' => ['required', 'array'],
            'settings.notifications.*' => ['required', 'boolean'],
        ];
    }
}
