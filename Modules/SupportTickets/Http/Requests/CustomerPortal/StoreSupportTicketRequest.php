<?php

namespace Modules\SupportTickets\Http\Requests\CustomerPortal;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Rules\File;
use Modules\SupportTickets\Services\SupportTicketAttachmentService;

class StoreSupportTicketRequest extends FormRequest
{
    protected function prepareForValidation(): void
    {
        $this->merge([
            'subject' => $this->cleanSingleLine($this->input('subject')),
            'description' => $this->cleanMultiline($this->input('description')),
        ]);
    }

    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        $maxKilobytes = app(SupportTicketAttachmentService::class)->maxFileMb() * 1024;

        return [
            'subject' => ['bail', 'required', 'string', 'min:5', 'max:255'],
            'description' => ['bail', 'required', 'string', 'min:10', 'max:10000'],
            'category_id' => [
                'nullable',
                'integer',
                Rule::exists('support_ticket_categories', 'id')->where('status', true),
            ],
            'priority' => ['nullable', Rule::in(['low', 'medium', 'high', 'urgent'])],
            'attachments' => ['sometimes', 'array', 'max:'.SupportTicketAttachmentService::MAX_FILES_PER_ACTION],
            'attachments.*' => [
                'bail',
                'required',
                File::types(SupportTicketAttachmentService::ALLOWED_EXTENSIONS)->min(1)->max($maxKilobytes),
            ],
            'customer_id' => ['prohibited'],
            'assigned_to' => ['prohibited'],
            'status' => ['prohibited'],
            'source' => ['prohibited'],
            'created_by' => ['prohibited'],
            'internal_note' => ['prohibited'],
        ];
    }

    private function cleanSingleLine(mixed $value): mixed
    {
        return is_string($value)
            ? trim(preg_replace('/[\x00-\x1F\x7F]+/u', ' ', $value) ?? $value)
            : $value;
    }

    private function cleanMultiline(mixed $value): mixed
    {
        return is_string($value)
            ? trim(preg_replace('/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]+/u', '', $value) ?? $value)
            : $value;
    }
}
