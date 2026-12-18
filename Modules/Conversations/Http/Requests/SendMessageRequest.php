<?php

namespace Modules\Conversations\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class SendMessageRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        $maxKilobytes = max(1, (int) config('conversations.messages.max_upload_mb', 16)) * 1024;
        $extensions = implode(',', config('conversations.messages.allowed_extensions', []));

        return [
            'body' => 'required_without:media_file|nullable|string|max:4096',
            'media_file' => "required_without:body|nullable|file|max:{$maxKilobytes}|mimes:{$extensions}",
            'caption' => 'nullable|string|max:1024',
            'reply_to_message_id' => [
                'nullable',
                'integer',
                Rule::exists('conversation_messages', 'id')->where('conversation_id', $this->route('conversation')?->id),
            ],
        ];
    }
}
