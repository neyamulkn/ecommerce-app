<?php

namespace Modules\SupportTickets\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rules\File;
use Modules\SupportTickets\Services\SupportTicketAttachmentService;

/** A staff message (or internal note) on an order's conversation, with optional files. */
class OrderConversationMessageRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        $maxKilobytes = app(SupportTicketAttachmentService::class)->maxFileMb() * 1024;

        return [
            'message' => ['bail', 'nullable', 'string', 'required_without:attachments', 'min:2', 'max:10000'],
            'is_internal' => ['nullable', 'boolean'],
            'attachments' => ['bail', 'nullable', 'array', 'required_without:message', 'max:'.SupportTicketAttachmentService::MAX_FILES_PER_ACTION],
            'attachments.*' => ['bail', 'required', File::types(SupportTicketAttachmentService::ALLOWED_EXTENSIONS)->min(1)->max($maxKilobytes)],
        ];
    }
}
