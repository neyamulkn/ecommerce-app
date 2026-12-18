<?php

namespace Modules\SupportTickets\Http\Requests\CustomerPortal;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rules\File;
use Modules\SupportTickets\Services\SupportTicketAttachmentService;

class StoreSupportTicketReplyRequest extends FormRequest
{
    protected function prepareForValidation(): void
    {
        if ($this->has('message')) {
            $message = $this->input('message');
            $this->merge([
                'message' => is_string($message)
                    ? trim(preg_replace('/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]+/u', '', $message) ?? $message)
                    : $message,
            ]);
        }
    }

    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        $maxKilobytes = app(SupportTicketAttachmentService::class)->maxFileMb() * 1024;

        return [
            'message' => ['bail', 'nullable', 'string', 'required_without:attachments', 'min:2', 'max:10000'],
            'attachments' => [
                'bail',
                'nullable',
                'array',
                'required_without:message',
                'max:'.SupportTicketAttachmentService::MAX_FILES_PER_ACTION,
            ],
            'attachments.*' => [
                'bail',
                'required',
                File::types(SupportTicketAttachmentService::ALLOWED_EXTENSIONS)->min(1)->max($maxKilobytes),
            ],
            'is_internal' => ['prohibited'],
            'author_id' => ['prohibited'],
            'author_type' => ['prohibited'],
            'status' => ['prohibited'],
        ];
    }
}
