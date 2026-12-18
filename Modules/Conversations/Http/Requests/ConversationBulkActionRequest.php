<?php

namespace Modules\Conversations\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class ConversationBulkActionRequest extends FormRequest
{
    public function authorize(): bool
    {
        $user = $this->user();

        return $user && ($user->hasPermission('conversations-inbox-view-all') || $user->hasPermission('conversations-inbox-assign'));
    }

    public function rules(): array
    {
        return [
            'conversation_ids' => ['required', 'array', 'min:1', 'max:100'],
            'conversation_ids.*' => ['integer', 'distinct', Rule::exists('conversations', 'id')],
            'action' => ['required', Rule::in(['assign_staff', 'assign_team', 'add_label', 'priority', 'close'])],
            'value' => $this->valueRules(),
        ];
    }

    private function valueRules(): array
    {
        return match ($this->input('action')) {
            'assign_staff' => ['required', 'integer', Rule::exists('users', 'id')->where('user_type', 'admin')->where('status', 'active')],
            'assign_team' => ['required', 'integer', Rule::exists('conversation_teams', 'id')->where('is_active', true)],
            'add_label' => ['required', 'string', 'max:100', Rule::exists('setting_options', 'name')->where('module', 'conversations')->where('group', 'labels')->where('is_active', true)],
            'priority' => ['required', Rule::in(['low', 'normal', 'high', 'urgent'])],
            default => ['nullable'],
        };
    }
}
