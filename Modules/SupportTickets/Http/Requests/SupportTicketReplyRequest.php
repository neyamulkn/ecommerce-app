<?php

namespace Modules\SupportTickets\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Rules\File;
use Modules\SupportTickets\Models\SupportTicket;
use Modules\SupportTickets\Models\SupportTicketReply;
use Modules\SupportTickets\Services\SupportTicketAttachmentService;

class SupportTicketReplyRequest extends FormRequest
{
    protected function prepareForValidation(): void
    {
        $message = $this->input('message');
        if (is_string($message)) {
            $this->merge([
                'message' => trim(preg_replace('/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]+/u', '', $message) ?? $message),
            ]);
        }
    }

    public function authorize(): bool
    {
        $ticket = $this->route('ticket');
        $reply = $this->route('reply');
        $user = $this->user();

        if (! $ticket instanceof SupportTicket || ! $user) {
            return false;
        }

        if ($reply instanceof SupportTicketReply) {
            return $user->can('updateReply', [$ticket, $reply]);
        }

        return $user->can('reply', $ticket);
    }

    public function rules(): array
    {
        $maxKilobytes = app(SupportTicketAttachmentService::class)->maxFileMb() * 1024;
        $reply = $this->route('reply');
        $updating = $reply instanceof SupportTicketReply;

        return [
            'message' => $updating
                ? ['bail', 'nullable', 'string', 'min:2', 'max:10000']
                : ['bail', 'nullable', 'string', 'required_without:attachments', 'min:2', 'max:10000'],
            'attachments' => [
                'bail',
                'nullable',
                'array',
                Rule::requiredIf(! $updating && ! $this->filled('message')),
                'max:'.SupportTicketAttachmentService::MAX_FILES_PER_ACTION,
            ],
            'attachments.*' => [
                'bail',
                'required',
                File::types(SupportTicketAttachmentService::ALLOWED_EXTENSIONS)->min(1)->max($maxKilobytes),
            ],
            'remove_attachment_ids' => $updating
                ? ['sometimes', 'array', 'max:'.SupportTicketAttachmentService::MAX_FILES_PER_ACTION]
                : ['prohibited'],
            'remove_attachment_ids.*' => $updating
                ? ['required', 'integer', 'distinct']
                : ['prohibited'],
            'is_internal' => ['sometimes', 'boolean'],
            'type' => ['nullable', Rule::in(['reply', 'note'])],
        ];
    }

    public function withValidator($validator): void
    {
        $reply = $this->route('reply');
        if (! $reply instanceof SupportTicketReply) {
            return;
        }

        $validator->after(function ($validator) use ($reply): void {
            $removeIds = collect($this->input('remove_attachment_ids', []))
                ->map(fn ($id): int => (int) $id)
                ->unique()
                ->values();

            $ownedRemovalCount = $removeIds->isEmpty()
                ? 0
                : $reply->attachments()->whereKey($removeIds)->count();

            if ($ownedRemovalCount !== $removeIds->count()) {
                $validator->errors()->add('remove_attachment_ids', 'One or more attachments do not belong to this reply.');

                return;
            }

            $finalAttachmentCount = $reply->attachments()->count()
                - $ownedRemovalCount
                + count($this->file('attachments', []));

            if ($finalAttachmentCount > SupportTicketAttachmentService::MAX_FILES_PER_ACTION) {
                $validator->errors()->add('attachments', 'A reply can contain up to '.SupportTicketAttachmentService::MAX_FILES_PER_ACTION.' files.');
            }

            if (trim((string) $this->input('message', '')) === '' && $finalAttachmentCount === 0) {
                $validator->errors()->add('message', 'Write a message or keep at least one attachment.');
            }
        });
    }
}
