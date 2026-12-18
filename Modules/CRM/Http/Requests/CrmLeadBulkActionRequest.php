<?php

namespace Modules\CRM\Http\Requests;

use App\Support\TimezoneDateTime;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

class CrmLeadBulkActionRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        $rules = [
            'action' => ['required', Rule::in(['change_status', 'assign', 'delete', 'schedule_follow_up'])],
            'selection' => ['required', 'array'],
            'selection.mode' => ['required', Rule::in(['ids'])],
            'selection.ids' => ['required', 'array', 'min:1', 'max:500'],
            'selection.ids.*' => ['required', 'integer', 'distinct', 'exists:crm_leads,id'],
            'values' => ['sometimes', 'array'],
            'values.status' => [
                Rule::requiredIf($this->input('action') === 'change_status'),
                'nullable',
                'string',
                'max:50',
                function (string $attribute, mixed $value, \Closure $fail): void {
                    if (in_array($value, ['converted', 'won', 'lost'], true)) {
                        $fail('Terminal lead statuses must be handled individually.');

                        return;
                    }

                    $valid = DB::table('crm_pipeline_stages')
                        ->whereNull('deleted_at')
                        ->where('entity_type', 'lead')
                        ->where('key', $value)
                        ->exists()
                        || DB::table('setting_options')
                            ->where('module', 'crm')
                            ->where('group', 'lead_statuses')
                            ->where('key', $value)
                            ->where('is_active', true)
                            ->exists();

                    if (! $valid) {
                        $fail('The selected lead status is invalid.');
                    }
                },
            ],
            'values.assigned_to' => [
                Rule::requiredIf(in_array($this->input('action'), ['assign', 'schedule_follow_up'], true)),
                'nullable',
                'integer',
                Rule::exists('users', 'id')->where('user_type', 'admin'),
            ],
        ];

        if ($this->input('action') === 'schedule_follow_up') {
            $rules['values.follow_up_type'] = ['required', 'string', 'max:80', Rule::exists('setting_options', 'key')->where(fn ($query) => $query->whereIn('module', ['crm', 'global'])->where('group', 'follow_up_types')->where('is_active', true))];
            $rules['values.follow_up_at'] = ['bail', 'required', 'date', function (string $attribute, mixed $value, \Closure $fail): void {
                if (TimezoneDateTime::toUtc($value, business_timezone())->lessThanOrEqualTo(now())) {
                    $fail('Choose a future follow-up date and time.');
                }
            }];
            $rules['values.description'] = ['required', 'string', 'max:2000'];
            $rules['values.send_reminder'] = ['required', 'boolean'];

            if (! $this->user()?->isSuperAdmin()) {
                $rules['values.assigned_to'][] = Rule::in([$this->user()?->id]);
            }
        }

        return $rules;
    }

    public function attributes(): array
    {
        return [
            'values.follow_up_type' => 'contact method',
            'values.follow_up_at' => 'follow-up time',
            'values.assigned_to' => 'assigned staff',
            'values.description' => 'follow-up purpose',
        ];
    }
}
