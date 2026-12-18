<?php

namespace Modules\Conversations\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class UpdateConversationSettingsRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'settings' => ['required', 'array'],
            'settings.general' => ['required', 'array'],
            'settings.general.enabled' => ['required', 'boolean'],
            'settings.general.default_language' => ['required', 'string', 'max:10'],
            'settings.general.business_hours_enabled' => ['required', 'boolean'],
            'settings.general.business_hours_start' => ['required', 'date_format:H:i'],
            'settings.general.business_hours_end' => ['required', 'date_format:H:i'],
            'settings.inbox.*' => ['nullable'],
            'settings.inbox.auto_create_contact' => ['required', 'boolean'],
            'settings.inbox.auto_create_conversation' => ['required', 'boolean'],
            'settings.inbox.auto_mark_read' => ['required', 'boolean'],
            'settings.inbox.reopen_closed_conversation' => ['required', 'boolean'],
            'settings.inbox.use_human_agent_tag' => ['required', 'boolean'],
            'settings.inbox.sync_contact_profile' => ['required', 'boolean'],
            'settings.inbox.send_read_receipts' => ['required', 'boolean'],
            'settings.inbox.send_typing_indicator' => ['required', 'boolean'],
            'settings.inbox.take_thread_control' => ['required', 'boolean'],
            'settings.inbox.capture_instagram_comments' => ['required', 'boolean'],
            'settings.inbox.close_after_days' => ['required', 'integer', 'min:0', 'max:3650'],
            'settings.assignment.default_team_id' => ['nullable', 'integer', 'exists:conversation_teams,id'],
            'settings.assignment.mode' => ['required', Rule::in(['manual', 'round_robin', 'least_busy', 'keyword'])],
            'settings.crm.enabled' => ['required', 'boolean'],
            'settings.crm.auto_create_lead' => ['required', 'boolean'],
            'settings.crm.manual_convert' => ['required', 'boolean'],
            'settings.crm.duplicate_check' => ['required', 'boolean'],
            'settings.crm.default_lead_source' => ['nullable', 'string', 'max:100'],
            'settings.crm.default_lead_status' => ['required', 'string', 'max:100'],
            'settings.crm.default_pipeline_id' => ['nullable', 'integer'],
            'settings.crm.default_stage_id' => ['nullable', 'integer'],
            'settings.crm.assign_to_conversation_staff' => ['required', 'boolean'],
            'settings.crm.save_first_message_as_note' => ['required', 'boolean'],
            'settings.security.retry_failed_webhooks' => ['required', 'boolean'],
            'settings.security.webhook_max_attempts' => ['required', 'integer', 'min:1', 'max:20'],
            'settings.security.rate_limit_per_minute' => ['required', 'integer', 'min:1', 'max:10000'],
            'settings.security.webhook_verify_token' => ['nullable', 'string', 'max:190'],
            'settings.meta_app' => ['sometimes', 'array'],
            'settings.meta_app.app_id' => ['nullable', 'string', 'max:30', 'regex:/^[0-9]+$/'],
            'settings.meta_app.config_id' => ['nullable', 'string', 'max:30', 'regex:/^[0-9]+$/'],
            'settings.meta_app.whatsapp_config_id' => ['nullable', 'string', 'max:30', 'regex:/^[0-9]+$/'],
            'settings.meta_app.app_secret' => ['nullable', 'string', 'regex:/^[a-f0-9]{32}$/i'],
        ];
    }
}
