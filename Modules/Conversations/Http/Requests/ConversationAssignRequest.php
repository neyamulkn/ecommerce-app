<?php

namespace Modules\Conversations\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class ConversationAssignRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'assigned_to' => 'nullable|exists:users,id',
            'assigned_team_id' => 'nullable|exists:conversation_teams,id',
        ];
    }
}
