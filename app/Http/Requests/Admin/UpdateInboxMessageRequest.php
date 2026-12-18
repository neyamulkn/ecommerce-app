<?php

namespace App\Http\Requests\Admin;

use App\Models\InboxMessage;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rules\File;

class UpdateInboxMessageRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user() !== null;
    }

    protected function prepareForValidation(): void
    {
        if ($this->has('body')) {
            $this->merge(['body' => trim((string) $this->input('body'))]);
        }
    }

    public function rules(): array
    {
        $maxFiles = (int) config('inbox.attachments.max_files', 5);
        $maxKilobytes = (int) config('inbox.attachments.max_file_mb', 5) * 1024;

        return [
            'body' => ['nullable', 'string', 'min:2', 'max:10000'],
            'attachments' => ['sometimes', 'array', 'max:'.$maxFiles],
            'attachments.*' => [
                'file',
                File::types(config('inbox.attachments.allowed_extensions', []))
                    ->min(1)
                    ->max($maxKilobytes),
            ],
            'remove_attachment_ids' => ['sometimes', 'array', 'max:'.$maxFiles],
            'remove_attachment_ids.*' => ['required', 'integer', 'distinct'],
        ];
    }

    public function withValidator($validator): void
    {
        $validator->after(function ($validator): void {
            $message = InboxMessage::query()
                ->where('inbox_item_id', (int) $this->route('item'))
                ->with('attachments:id,inbox_message_id')
                ->find((int) $this->route('message'));

            if (! $message) {
                return;
            }

            $removeIds = collect($this->input('remove_attachment_ids', []))
                ->map(fn ($id): int => (int) $id)
                ->unique()
                ->values();
            $existingIds = $message->attachments->modelKeys();

            if ($removeIds->diff($existingIds)->isNotEmpty()) {
                $validator->errors()->add('remove_attachment_ids', 'One or more attachments do not belong to this message.');

                return;
            }

            $finalAttachmentCount = count($existingIds)
                - $removeIds->count()
                + count($this->file('attachments', []));
            $maxFiles = (int) config('inbox.attachments.max_files', 5);

            if ($finalAttachmentCount > $maxFiles) {
                $validator->errors()->add('attachments', "A message can contain up to {$maxFiles} files.");
            }

            if (trim((string) $this->input('body', '')) === '' && $finalAttachmentCount === 0) {
                $validator->errors()->add('body', 'Write a message or keep at least one attachment.');
            }
        });
    }
}
