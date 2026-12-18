<?php

namespace App\Services\Inbox;

use App\Models\ContactFormSubmission;
use App\Models\InboxItem;
use Illuminate\Support\Facades\DB;

class EnquiryInboxService
{
    public function __construct(private readonly InboxThreadService $threads) {}

    public function create(ContactFormSubmission $submission): InboxItem
    {
        $fields = collect($submission->fields ?? []);
        $name = $this->fieldValue($fields, ['name', 'full_name', 'customer_name'], ['text']);
        $email = $this->fieldValue($fields, ['email', 'email_address'], ['email']);
        $phone = $this->fieldValue($fields, ['phone', 'mobile', 'telephone'], ['tel']);
        $subject = $this->fieldValue($fields, ['subject', 'purpose', 'service', 'interested_service'])
            ?: 'New enquiry from '.($submission->form_name ?: 'Contact Form');
        $body = $this->fieldValue($fields, ['message', 'details', 'enquiry', 'question'], ['textarea'])
            ?: $this->fieldSummary($fields);

        $item = $this->threads->create(
            itemData: [
                'item_type' => 'enquiry',
                'subject' => mb_substr($subject, 0, 255),
                'status' => 'open',
                'priority' => 'normal',
                'metadata' => ['form_name' => $submission->form_name],
            ],
            sourceData: [
                'provider_key' => 'enquiries',
                'source_type' => 'contact_form',
                'source_id' => (string) $submission->id,
                'channel' => 'web',
                'can_reply' => filled($email),
                'metadata' => ['source_url' => $submission->source_url],
            ],
            messageData: [
                'body' => $body ?: 'A customer submitted the contact form.',
                'message_type' => 'text',
                'sender_name' => $name ?: 'Website visitor',
                'metadata' => ['submission_id' => $submission->id],
            ],
            contactData: [
                'name' => $name,
                'email' => $email,
                'phone' => $phone,
                'locale' => $submission->locale,
                'timezone' => data_get($submission->visitor_location, 'timezone'),
            ],
        );

        $submission->forceFill(['inbox_item_id' => $item->id])->save();

        return $item;
    }

    public function details(InboxItem $item): ?array
    {
        $source = $item->sources->firstWhere('provider_key', 'enquiries');
        if (! $source) {
            return null;
        }

        $submission = ContactFormSubmission::query()
            ->select([
                'id', 'form_name', 'fields', 'locale', 'source_url', 'user_agent',
                'submitted_from_ip', 'visitor_location', 'created_at',
            ])
            ->find((int) $source->source_id);

        if (! $submission) {
            return null;
        }

        return [
            'id' => $submission->id,
            'form_name' => $submission->form_name,
            'fields' => $submission->fields ?? [],
            'locale' => $submission->locale,
            'source_url' => $submission->source_url,
            'user_agent' => $submission->user_agent,
            'submitted_from_ip' => $submission->submitted_from_ip,
            'visitor_location' => $submission->visitor_location ?? [],
            'created_at' => $submission->created_at?->toISOString(),
        ];
    }

    public function updateStatus(InboxItem $item, string $status): InboxItem
    {
        $source = $item->sources()->where('provider_key', 'enquiries')->firstOrFail();

        return DB::transaction(function () use ($item, $source, $status): InboxItem {
            $item->update([
                'status' => $status,
                'resolved_at' => $status === 'resolved' ? now() : null,
            ]);
            ContactFormSubmission::query()
                ->whereKey((int) $source->source_id)
                ->update(['status' => 'read']);

            return $item->fresh(['contact', 'assignee:id,name,photo', 'assignees:id,name,photo', 'sources']);
        });
    }

    private function fieldValue($fields, array $keys, array $types = []): ?string
    {
        $filled = fn (array $field): bool => trim((string) ($field['value'] ?? '')) !== '';
        // A field named for it first (full_name), else the first filled field of that type; an earlier empty text
        // field (e.g. "Other destination") must not hide the name.
        $field = $fields->first(fn (array $field): bool => in_array(strtolower(str_replace([' ', '-'], '_', (string) ($field['key'] ?? ''))), $keys, true))
            ?? ($types === [] ? null : $fields->first(fn (array $field): bool => $filled($field) && in_array(strtolower((string) ($field['type'] ?? '')), $types, true)));
        $value = trim((string) ($field['value'] ?? ''));

        return $value !== '' ? $value : null;
    }

    private function fieldSummary($fields): string
    {
        return $fields
            ->filter(fn (array $field): bool => filled($field['value'] ?? null))
            ->map(fn (array $field): string => ($field['label'] ?? $field['key'] ?? 'Field').': '.(is_bool($field['value']) ? ($field['value'] ? 'Yes' : 'No') : $field['value']))
            ->implode("\n");
    }
}
