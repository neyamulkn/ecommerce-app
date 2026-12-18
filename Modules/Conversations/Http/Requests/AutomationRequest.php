<?php

namespace Modules\Conversations\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;
use Modules\Conversations\Enums\Channel;

class AutomationRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'name' => ['required', 'string', 'max:190'],
            'trigger' => ['required', Rule::in([
                'incoming_message',
                'new_conversation',
                'keyword_match',
                'inside_business_hours',
                'outside_business_hours',
                'staff_response_overdue',
                'conversation_inactive',
            ])],
            'conditions' => ['nullable', 'array'],
            'conditions.keyword' => ['nullable', 'string', 'max:190', 'required_if:trigger,keyword_match'],
            'conditions.channel' => ['nullable', Rule::in(Channel::values())],
            'conditions.account_id' => ['nullable', 'integer', 'exists:communication_accounts,id'],
            'conditions.cooldown_minutes' => ['nullable', 'integer', 'min:0', 'max:43200'],
            'conditions.once_per_conversation' => ['nullable', 'boolean'],
            'conditions.minutes' => ['nullable', 'integer', 'min:1', 'max:10080', 'required_if:trigger,staff_response_overdue'],
            'conditions.days' => ['nullable', 'integer', 'min:1', 'max:365', 'required_if:trigger,conversation_inactive'],
            'actions' => [
                'required',
                'array',
                function (string $attribute, mixed $value, \Closure $fail): void {
                    $hasAction = collect((array) $value)->only([
                        'assign_team_id',
                        'assign_staff_id',
                        'label',
                        'priority',
                        'auto_reply',
                        'create_lead',
                        'notify_staff',
                        'notify_manager',
                        'reassign',
                        'conversation_status',
                    ])->contains(
                        fn ($item) => $item !== null && $item !== '' && $item !== false
                    );

                    if (! $hasAction) {
                        $fail('At least one automation action is required.');
                    }
                },
            ],
            'actions.assign_team_id' => ['nullable', 'integer', 'exists:conversation_teams,id'],
            'actions.assign_staff_id' => ['nullable', 'integer', 'exists:users,id'],
            'actions.staff_strategy' => ['nullable', Rule::in(['team_queue', 'round_robin', 'least_busy'])],
            'actions.label' => ['nullable', 'string', 'max:100'],
            'actions.priority' => ['nullable', Rule::in(['low', 'normal', 'high', 'urgent'])],
            'actions.auto_reply' => ['nullable', 'string', 'max:4096'],
            'actions.create_lead' => ['nullable', 'boolean'],
            'actions.stop_after_match' => ['nullable', 'boolean'],
            'actions.notify_staff' => ['nullable', 'boolean'],
            'actions.notify_manager' => ['nullable', 'boolean'],
            'actions.reassign' => ['nullable', 'boolean'],
            'actions.conversation_status' => ['nullable', Rule::in(['open', 'pending', 'resolved', 'closed'])],
            'priority' => ['required', 'integer', 'min:1', 'max:10000'],
            'is_active' => ['required', 'boolean'],
        ];
    }
}
