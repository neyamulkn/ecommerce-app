<?php

namespace App\Services\ContactForms;

use Illuminate\Contracts\Encryption\DecryptException;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Str;
use InvalidArgumentException;

class ContactFormDefinitionService
{
    private const ACTIONS = ['store', 'email', 'store_email'];

    private const FIELD_TYPES = [
        'text', 'email', 'tel', 'number', 'url', 'date',
        'textarea', 'select', 'radio', 'checkbox', 'checkboxes',
    ];

    public function prepareSections(array $sections, array $context = []): array
    {
        return array_map(
            fn (mixed $section): mixed => is_array($section)
                ? $this->prepareNode($section, $context)
                : $section,
            $sections
        );
    }

    /**
     * A form built in code rather than in the page builder (title, fields, submitAction, crmLeadHandling...): the
     * content with its signed `submissionToken`, ready for POST /contact-form/submit.
     */
    public function form(array $content): array
    {
        return $this->prepareSections([['type' => 'ContactForm', 'content' => $content]])[0]['content'];
    }

    public function decode(string $token): array
    {
        try {
            $definition = json_decode(Crypt::decryptString($token), true, 32, JSON_THROW_ON_ERROR);
        } catch (DecryptException|\JsonException) {
            throw new InvalidArgumentException('This form is unavailable. Please refresh the page and try again.');
        }

        if (! is_array($definition) || ($definition['version'] ?? null) !== 1) {
            throw new InvalidArgumentException('This form is unavailable. Please refresh the page and try again.');
        }

        $issuedAt = (int) ($definition['issued_at'] ?? 0);
        if ($issuedAt < now()->subDays(7)->getTimestamp() || $issuedAt > now()->addMinutes(5)->getTimestamp()) {
            throw new InvalidArgumentException('This form has expired. Please refresh the page and try again.');
        }

        return $definition;
    }

    /** A signed public enquiry form shared by module detail pages. */
    public function enquiry(string $entityLabel, string $entityTitle): array
    {
        $nodes = $this->prepareSections([[
            'type' => 'ContactForm',
            'content' => [
                'title' => $entityLabel.' Enquiry: '.$entityTitle,
                'submitAction' => 'store',
                'submitText' => 'Send Enquiry',
                'successMessage' => 'Thank you! Your enquiry has been received.',
                'fields' => [
                    ['key' => 'full_name', 'label' => 'Full Name', 'type' => 'text', 'required' => true],
                    ['key' => 'email', 'label' => 'Email Address', 'type' => 'email', 'required' => true],
                    ['key' => 'phone', 'label' => 'Phone Number', 'type' => 'tel', 'required' => false],
                    ['key' => 'message', 'label' => 'Your Enquiry', 'type' => 'textarea', 'required' => true],
                ],
            ],
        ]]);

        return $nodes[0]['content'];
    }

    private function prepareNode(array $node, array $context): array
    {
        if ($this->isFormWidget($node)) {
            $content = is_array($node['content'] ?? null) ? $node['content'] : [];
            $definition = $this->definition($content, $context);

            unset(
                $content['submitAction'],
                $content['recipientEmail'],
                $content['emailSubject'],
                $content['crmLeadHandling']
            );
            $content['submissionToken'] = Crypt::encryptString(json_encode(
                $definition,
                JSON_THROW_ON_ERROR | JSON_UNESCAPED_SLASHES
            ));
            $node['content'] = $content;
        }

        foreach ($node as $key => $value) {
            if ($key === 'content' && $this->isFormWidget($node)) {
                continue;
            }

            if (is_array($value)) {
                $node[$key] = array_is_list($value)
                    ? array_map(fn (mixed $item): mixed => is_array($item) ? $this->prepareNode($item, $context) : $item, $value)
                    : $this->prepareNode($value, $context);
            }
        }

        return $node;
    }

    private function isFormWidget(array $node): bool
    {
        return strcasecmp((string) ($node['type'] ?? ''), 'ContactForm') === 0;
    }

    private function definition(array $content, array $context): array
    {
        $action = in_array($content['submitAction'] ?? null, self::ACTIONS, true)
            ? $content['submitAction']
            : 'store';
        $recipient = filter_var(trim((string) ($content['recipientEmail'] ?? '')), FILTER_VALIDATE_EMAIL) ?: null;
        $leadHandling = in_array($content['crmLeadHandling'] ?? null, ['default', 'automatic', 'disabled'], true)
            ? $content['crmLeadHandling']
            : 'default';

        return [
            'version' => 1,
            'issued_at' => now()->getTimestamp(),
            'form_name' => $this->plainText($content['title'] ?? 'Contact Form', 150, 'Contact Form'),
            'action' => $action,
            'recipient_email' => $recipient,
            'email_subject' => $this->plainText(
                $content['emailSubject'] ?? 'New Website Enquiry',
                180,
                'New Website Enquiry'
            ),
            'lead_handling' => $leadHandling,
            'fields' => $this->normalizeFields($content['fields'] ?? []),
            'context' => [
                'locale' => Str::limit((string) ($context['locale'] ?? app()->getLocale()), 10, ''),
            ],
        ];
    }

    private function normalizeFields(mixed $fields): array
    {
        if (! is_array($fields)) {
            return [];
        }

        $normalized = [];
        $used = [];

        foreach (array_slice($fields, 0, 30) as $index => $field) {
            if (! is_array($field)) {
                continue;
            }

            $key = Str::snake((string) ($field['key'] ?? $field['label'] ?? 'field_'.($index + 1)));
            $key = preg_replace('/[^a-z0-9_]/', '', $key) ?: 'field_'.($index + 1);
            if (isset($used[$key])) {
                $key .= '_'.($index + 1);
            }
            $used[$key] = true;

            $type = strtolower((string) ($field['type'] ?? 'text'));
            $normalized[] = [
                'key' => Str::limit($key, 64, ''),
                'label' => $this->plainText($field['label'] ?? 'Field '.($index + 1), 120, 'Field '.($index + 1)),
                'type' => in_array($type, self::FIELD_TYPES, true) ? $type : 'text',
                'required' => (bool) ($field['required'] ?? false),
                'options' => $this->normalizeOptions($field['options'] ?? ''),
            ];
        }

        return $normalized;
    }

    private function normalizeOptions(mixed $options): array
    {
        $values = is_array($options) ? $options : explode(',', (string) $options);

        return collect($values)
            ->map(fn (mixed $value): string => $this->plainText($value, 120, ''))
            ->filter()
            ->unique()
            ->take(50)
            ->values()
            ->all();
    }

    private function plainText(mixed $value, int $limit, string $fallback): string
    {
        $value = preg_replace('/[\x00-\x1F\x7F]/u', ' ', strip_tags((string) $value));
        $value = trim(preg_replace('/\s+/u', ' ', $value) ?? '');

        return Str::limit($value !== '' ? $value : $fallback, $limit, '');
    }
}
