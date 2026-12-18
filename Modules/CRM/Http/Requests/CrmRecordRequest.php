<?php

namespace Modules\CRM\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;
use Modules\CRM\Models\CrmLead;
use Modules\CRM\Services\CrmRecordService;

class CrmRecordRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    protected function prepareForValidation(): void
    {
        $entity = (string) $this->route('entity');

        if (! in_array($entity, ['customers', 'leads'], true)) {
            return;
        }

        $updates = [];

        foreach (['tags', 'emails'] as $field) {
            if (is_string($this->input($field))) {
                $updates[$field] = collect(explode(',', $this->input($field)))
                    ->map(fn (string $value): string => trim($value))
                    ->filter()
                    ->values()
                    ->all();
            }
        }

        // A lead can be interested in several services; they are stored as "key1,key2".
        if (is_array($this->input('interested_module'))) {
            $updates['interested_module'] = implode(',', CrmLead::interestedServiceKeys($this->input('interested_module'))) ?: null;
        }

        foreach (['contacts', 'addresses', 'custom_fields', 'metadata'] as $field) {
            if (is_string($this->input($field))) {
                $decoded = json_decode($this->input($field), true);

                if (json_last_error() === JSON_ERROR_NONE && is_array($decoded)) {
                    $updates[$field] = $decoded;
                }
            }
        }

        if (array_key_exists('portal_enabled', $this->all())) {
            $updates['portal_enabled'] = filter_var($this->input('portal_enabled'), FILTER_VALIDATE_BOOLEAN);
        }

        if (array_key_exists('send_set_password_email', $this->all())) {
            $updates['send_set_password_email'] = filter_var($this->input('send_set_password_email'), FILTER_VALIDATE_BOOLEAN);
        }

        if ($updates !== []) {
            $this->merge($updates);
        }
    }

    public function rules(): array
    {
        return match ((string) $this->route('entity')) {
            'customers' => $this->customerRules(),
            'leads' => $this->leadRules(),
            'follow-ups' => $this->followUpRules(),
            'notes' => $this->noteRules(),
            'documents' => $this->documentRules(),
            'setting-options' => $this->settingOptionRules(),
            'pipeline-stages' => $this->pipelineStageRules(),
            default => [],
        };
    }

    private function customerRules(): array
    {
        return [
            'customer_type' => ['required', Rule::in(['individual', 'company'])],
            'name' => ['required', 'string', 'max:190'],
            'company_name' => ['nullable', 'string', 'max:190'],
            'email' => ['nullable', 'email', 'max:190'],
            'phone' => ['nullable', 'string', 'max:50'],
            'alternate_phone' => ['nullable', 'string', 'max:50'],
            'whatsapp_number' => ['nullable', 'string', 'max:50'],
            'preferred_contact_channel' => ['nullable', Rule::in(['phone', 'email', 'whatsapp', 'sms'])],
            'preferred_language' => ['nullable', 'string', 'max:20'],
            'website' => ['nullable', 'url', 'max:190'],
            'address' => ['nullable', 'string', 'max:1000'],
            'city' => ['nullable', 'string', 'max:100'],
            'state' => ['nullable', 'string', 'max:100'],
            'zip_code' => ['nullable', 'string', 'max:30'],
            'country' => ['nullable', 'string', 'max:100'],
            'contacts' => ['nullable', 'array'],
            'contacts.*.name' => ['nullable', 'string', 'max:190'],
            'contacts.*.phone' => ['nullable', 'string', 'max:50'],
            'contacts.*.email' => ['nullable', 'email', 'max:190'],
            'contacts.*.designation' => ['nullable', 'string', 'max:100'],
            'emails' => ['nullable', 'array'],
            'emails.*' => ['email', 'max:190'],
            'addresses' => ['nullable', 'array'],
            'addresses.*.type' => ['nullable', 'string', 'max:80'],
            'addresses.*.address' => ['nullable', 'string', 'max:1000'],
            'addresses.*.city' => ['nullable', 'string', 'max:100'],
            'addresses.*.country' => ['nullable', 'string', 'max:100'],
            'tags' => ['nullable', 'array'],
            'tags.*' => ['string', 'max:50'],
            'customer_group' => ['nullable', 'string', 'max:100'],
            'source' => ['nullable', 'string', 'max:100'],
            'status' => ['nullable', 'string', 'max:50'],
            'priority' => ['nullable', Rule::in(['low', 'medium', 'high', 'urgent'])],
            'assigned_to' => $this->staffUserRules(),
            'portal_user_id' => ['nullable', 'integer', 'exists:users,id'],
            'portal_enabled' => ['nullable', 'boolean'],
            'portal_email' => ['nullable', 'email', 'max:190'],
            'portal_password' => ['nullable', 'string', 'min:8', 'confirmed'],
            'portal_password_confirmation' => ['nullable', 'string', 'min:8'],
            'send_set_password_email' => ['nullable', 'boolean'],
            'date_of_birth' => ['nullable', 'date'],
            'company_registration_no' => ['nullable', 'string', 'max:120'],
            'tax_no' => ['nullable', 'string', 'max:120'],
            'agent_license_no' => ['nullable', 'string', 'max:120'],
            'last_activity_at' => ['nullable', 'date'],
            'last_order_at' => ['nullable', 'date'],
            'lifetime_value' => ['nullable', 'numeric', 'min:0'],
            'custom_fields' => ['nullable', 'array'],
            'metadata' => ['nullable', 'array'],
        ];
    }

    public function withValidator($validator): void
    {
        if ((string) $this->route('entity') !== 'customers' || $this->isMethod('put') || $this->isMethod('patch')) {
            return;
        }

        $validator->sometimes('portal_email', ['required'], fn (): bool => $this->boolean('portal_enabled') && blank($this->input('email')));

        $validator->after(function ($validator): void {
            if (! $this->boolean('portal_enabled')) {
                return;
            }

            $sendSetupEmail = $this->boolean('send_set_password_email', true);

            if (! $sendSetupEmail && blank($this->input('portal_password'))) {
                $validator->errors()->add(
                    'portal_password',
                    'The admin password field is required when set password email is not sent.'
                );
            }
        });
    }

    private function leadRules(): array
    {
        return [
            'customer_id' => ['nullable', 'integer', 'exists:customers,id'],
            'name' => [$this->route('record') ? 'sometimes' : 'required', 'string', 'max:190'],
            'company_name' => ['nullable', 'string', 'max:190'],
            'email' => ['nullable', 'email', 'max:190'],
            'phone' => ['nullable', 'string', 'max:50'],
            'whatsapp_number' => ['nullable', 'string', 'max:50'],
            'country' => ['nullable', 'string', 'max:100'],
            'state' => ['nullable', 'string', 'max:100'],
            'city' => ['nullable', 'string', 'max:100'],
            'address' => ['nullable', 'string', 'max:1000'],
            'source' => [$this->route('record') ? 'sometimes' : 'required', 'string', 'max:100'],
            'status' => [
                $this->route('record') ? 'sometimes' : 'required',
                'string',
                'max:50',
                Rule::exists('crm_pipeline_stages', 'key')
                    ->where('entity_type', 'lead')
                    ->whereNull('deleted_at'),
            ],
            'priority' => ['nullable', Rule::in(['low', 'medium', 'high', 'urgent'])],
            'subject' => ['nullable', 'string', 'max:190'],
            'description' => ['nullable', 'string', 'max:2000'],
            'tags' => ['nullable', 'array'],
            'tags.*' => ['string', 'max:50'],
            'lead_score' => ['nullable', 'integer', 'min:0', 'max:100'],
            'quality_rating' => ['nullable', Rule::in(['cold', 'warm', 'hot', 'qualified', 'unqualified'])],
            'interested_module' => ['nullable', 'string', 'max:255'],
            'estimated_deal_value' => ['nullable', 'numeric', 'min:0'],
            'website' => ['nullable', 'url', 'max:190'],
            'expected_closing_date' => ['nullable', 'date'],
            'last_contacted_at' => ['nullable', 'date'],
            'custom_fields' => ['nullable', 'array'],
            'follow_up_at' => ['nullable', 'date'],
            'assigned_to' => $this->staffUserRules(),
            'transfer_reason' => ['nullable', 'string', 'max:1000'],
            'lost_reason' => ['nullable', 'string', 'max:100'],
            'lost_reason_note' => ['nullable', 'string', 'max:1000'],
            'metadata' => ['nullable', 'array'],
        ];
    }

    private function followUpRules(): array
    {
        return [
            'follow_up_type' => ['required', 'string', 'max:80'],
            'related_entity' => ['required_without:related_type', Rule::in(array_keys(CrmRecordService::RELATED_MODELS))],
            'related_type' => ['nullable', 'string', 'max:190'],
            'related_id' => ['required', 'integer'],
            'follow_up_at' => ['required', 'date'],
            'description' => ['nullable', 'string', 'max:2000'],
            'status' => ['nullable', 'string', 'max:50'],
            'result' => ['nullable', 'string', 'max:2000'],
            'next_follow_up_at' => ['nullable', 'date'],
            'next_follow_up_purpose' => ['nullable', 'required_with:next_follow_up_at', 'string', 'max:2000'],
            'next_assigned_to' => [
                'nullable',
                'required_with:next_follow_up_at',
                'integer',
                Rule::exists('users', 'id')->where(fn ($query) => $query->where('user_type', 'admin')),
            ],
            'remind_at' => ['nullable', 'date'],
            'send_reminder' => ['nullable', 'boolean'],
            'reminder_offset_minutes' => ['nullable', 'integer', 'min:1', 'max:10080'],
            'reminder_channels' => ['nullable', 'array'],
            'reminder_channels.*' => [Rule::in(['email', 'sms'])],
            'assigned_to' => $this->staffUserRules(),
            'metadata' => ['nullable', 'array'],
        ];
    }

    private function noteRules(): array
    {
        return [
            'related_entity' => ['required_without:related_type', Rule::in(array_keys(CrmRecordService::RELATED_MODELS))],
            'related_type' => ['nullable', 'string', 'max:190'],
            'related_id' => ['required', 'integer'],
            'note' => ['required', 'string', 'max:3000'],
            'is_private' => ['nullable', 'boolean'],
            'is_pinned' => ['nullable', 'boolean'],
        ];
    }

    private function documentRules(): array
    {
        return [
            'related_entity' => ['required_without:related_type', Rule::in(array_keys(CrmRecordService::RELATED_MODELS))],
            'related_type' => ['nullable', 'string', 'max:190'],
            'related_id' => ['required', 'integer'],
            'document_type' => ['nullable', 'string', 'max:80'],
            'file' => [$this->isMethod('post') ? 'required' : 'nullable', 'file', 'max:10240'],
            'original_name' => ['nullable', 'string', 'max:190'],
            'metadata' => ['nullable', 'array'],
        ];
    }

    private function settingOptionRules(): array
    {
        $recordId = $this->route('record');
        $group = (string) $this->input('group');

        return [
            'group' => ['required', 'string', 'max:80'],
            'key' => [
                'required',
                'string',
                'max:80',
                Rule::unique('setting_options', 'key')
                    ->where(fn ($query) => $query
                        ->where('module', 'crm')
                        ->where('group', $group))
                    ->ignore($recordId),
            ],
            'name' => ['required', 'string', 'max:190'],
            'color' => ['nullable', 'string', 'max:30'],
            'is_default' => ['nullable', 'boolean'],
            'is_active' => ['nullable', 'boolean'],
            'sort_order' => ['nullable', 'integer', 'min:0'],
            'metadata' => ['nullable', 'array'],
        ];
    }

    private function pipelineStageRules(): array
    {
        return [
            'entity_type' => ['required', Rule::in(['lead', 'deal'])],
            'key' => ['required', 'string', 'max:80'],
            'name' => ['required', 'string', 'max:190'],
            'color' => ['nullable', 'string', 'max:30'],
            'is_default' => ['nullable', 'boolean'],
            'is_won' => ['nullable', 'boolean'],
            'is_lost' => ['nullable', 'boolean'],
            'show_in_summary' => ['nullable', 'boolean'],
            'sort_order' => ['nullable', 'integer', 'min:0'],
            'metadata' => ['nullable', 'array'],
        ];
    }

    private function staffUserRules(): array
    {
        return [
            'nullable',
            'integer',
            Rule::exists('users', 'id')->where(fn ($query) => $query->where('user_type', 'admin')),
        ];
    }
}
