<?php

namespace App\Services\ContactForms;

use App\Events\ContactFormSubmitted;
use App\Jobs\SendContactFormSubmissionEmail;
use App\Models\ContactFormSubmission;
use App\Models\User;
use App\Rules\PersonName;
use App\Rules\PlainText;
use App\Services\Inbox\EnquiryInboxService;
use App\Services\NotificationService;
use App\Services\Queue\QueueDispatchService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Validator;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use InvalidArgumentException;
use Throwable;

class ContactFormSubmissionService
{
    public function __construct(
        private readonly ContactFormDefinitionService $definitions,
        private readonly NotificationService $notifications,
        private readonly VisitorContextService $visitors,
        private readonly EnquiryInboxService $inbox,
    ) {}

    public function submit(array $payload, Request $request): array
    {
        if (trim((string) ($payload['website'] ?? '')) !== '') {
            return ['accepted' => true];
        }

        $definition = $this->definitions->decode($payload['token']);
        $values = $this->validateValues($payload['values'], $definition['fields'] ?? []);
        $fields = $this->toStoredFields($values, $definition['fields'] ?? []);
        $visitorLocation = $this->visitors->resolve($request, $payload['visitor'] ?? []);
        $sourceUrl = $this->safeUrl($request->headers->get('referer'));
        $userAgent = mb_substr((string) $request->userAgent(), 0, 500);
        $visitorIp = $request->ip();
        $context = is_array($definition['context'] ?? null) ? $definition['context'] : [];
        $action = in_array($definition['action'] ?? null, ['store', 'email', 'store_email'], true)
            ? $definition['action']
            : 'store';

        if (in_array($action, ['email', 'store_email'], true) && empty($definition['recipient_email'])) {
            throw new InvalidArgumentException('This form is not configured correctly. Please contact the site administrator.');
        }

        $submission = DB::transaction(function () use ($definition, $fields, $context, $sourceUrl, $userAgent, $visitorIp, $visitorLocation): ContactFormSubmission {
            $submission = ContactFormSubmission::query()->create([
                'form_name' => $definition['form_name'] ?? 'Contact Form',
                'fields' => $fields,
                'lead_handling' => in_array($definition['lead_handling'] ?? null, ['default', 'automatic', 'disabled'], true)
                    ? $definition['lead_handling']
                    : 'default',
                'locale' => $context['locale'] ?? null,
                'source_url' => $sourceUrl,
                'user_agent' => $userAgent,
                'submitted_from_ip' => $visitorIp,
                'visitor_location' => $visitorLocation ?: null,
            ]);

            $this->inbox->create($submission);

            return $submission->refresh();
        });

        $this->notifyAdmins($submission);
        ContactFormSubmitted::dispatch((int) $submission->getKey());

        if (in_array($action, ['email', 'store_email'], true)) {
            QueueDispatchService::dispatch(
                feature: 'contact_form_email',
                job: new SendContactFormSubmissionEmail(
                    (string) $definition['recipient_email'],
                    (string) ($definition['email_subject'] ?? 'New Website Enquiry'),
                    (string) ($definition['form_name'] ?? 'Contact Form'),
                    $fields,
                    now()->toIso8601String(),
                    [
                        'source_url' => $sourceUrl,
                        'locale' => $context['locale'] ?? null,
                        'visitor_ip' => $visitorIp,
                        'visitor_location' => $visitorLocation,
                        'user_agent' => $userAgent,
                    ]),
            );
        }

        return ['accepted' => true];
    }

    public function bulkAction(array $payload): array
    {
        $ids = array_values(array_unique($payload['selection']['ids']));
        $query = ContactFormSubmission::query()->whereKey($ids);

        $processed = match ($payload['action']) {
            'mark_read' => $query->update(['status' => 'read']),
            'mark_unread' => $query->update(['status' => 'unread']),
            'delete' => $query->get()->each->delete()->count(),
        };

        return [
            'action' => $payload['action'],
            'requested_count' => count($ids),
            'processed_count' => $processed,
            'skipped_count' => count($ids) - $processed,
        ];
    }

    private function notifyAdmins(ContactFormSubmission $submission): void
    {
        try {
            $recipientIds = User::query()
                ->where('status', 'active')
                ->where(function ($query): void {
                    $query
                        ->where('user_type', 'admin')
                        ->orWhereHas('roles', function ($roleQuery): void {
                            $roleQuery->whereIn('roles.slug', ['admin', 'super-admin']);
                        });
                })
                ->pluck('id')
                ->map(fn (mixed $id): int => (int) $id)
                ->all();

            if ($recipientIds === []) {
                return;
            }

            $this->notifications->send(
                type: 'contact_form_submission',
                title: 'New enquiry from '.$submission->form_name,
                message: 'A new website enquiry is ready to review.',
                recipientIds: $recipientIds,
                notifiable: $submission,
                data: [
                    'submission_id' => $submission->getKey(),
                    'form_name' => $submission->form_name,
                    'route' => '/inbox?source=enquiries&item='.$submission->inbox_item_id,
                ],
                createdBy: null,
                channel: NotificationService::CHANNEL_DATABASE,
                priority: 1,
                panel: 'admin',
                channels: [NotificationService::CHANNEL_DATABASE]
            );
        } catch (Throwable $exception) {
            Log::warning('Contact form submission notification failed.', [
                'submission_id' => $submission->getKey(),
                'exception' => $exception,
            ]);
        }
    }

    private function validateValues(array $values, array $fields): array
    {
        $rules = [];
        $attributes = [];
        $allowed = [];

        foreach ($fields as $field) {
            $key = (string) ($field['key'] ?? '');
            if ($key === '') {
                continue;
            }

            $allowed[] = $key;
            $attributes[$key] = (string) ($field['label'] ?? $key);
            $rules[$key] = $this->rulesFor($field);
        }

        $unknown = array_diff(array_keys($values), $allowed);
        if ($unknown !== []) {
            throw ValidationException::withMessages(['values' => ['The submitted form contains unsupported fields.']]);
        }

        return Validator::make($values, $rules, [], $attributes)->validate();
    }

    private function rulesFor(array $field): array
    {
        $type = (string) ($field['type'] ?? 'text');
        $rules = [(bool) ($field['required'] ?? false) ? 'required' : 'nullable'];
        // A name field (full_name, first_name...) only takes a person's name.
        $isName = (bool) preg_match('/(^|_)name$/', (string) ($field['key'] ?? ''));

        return match ($type) {
            'email' => [...$rules, 'string', 'email:rfc', 'max:254'],
            'tel' => [...$rules, 'string', 'regex:/^[0-9+()\-\.\s]{5,32}$/'],
            'number' => [...$rules, 'numeric', 'between:-999999999999,999999999999'],
            'url' => [...$rules, 'string', 'url:http,https', 'max:2048'],
            'date' => [...$rules, 'date_format:Y-m-d'],
            'textarea' => [...$rules, 'string', 'max:5000', new PlainText(multiline: true)],
            'select', 'radio' => [...$rules, 'string', Rule::in($field['options'] ?? [])],
            'checkbox' => [...$rules, 'boolean'],
            // Several options picked at once: the widget sends them as one comma separated string.
            'checkboxes' => [...$rules, 'string', 'max:500', new PlainText],
            default => [...$rules, 'string', $isName ? 'max:150' : 'max:500', new PlainText, ...($isName ? [new PersonName] : [])],
        };
    }

    private function toStoredFields(array $values, array $fields): array
    {
        return collect($fields)->map(function (array $field) use ($values): array {
            $key = (string) ($field['key'] ?? '');

            return [
                'key' => $key,
                'label' => (string) ($field['label'] ?? $key),
                'type' => (string) ($field['type'] ?? 'text'),
                'value' => $values[$key] ?? null,
            ];
        })->values()->all();
    }

    private function safeUrl(?string $url): ?string
    {
        $url = mb_substr(trim((string) $url), 0, 2048);

        return filter_var($url, FILTER_VALIDATE_URL) ? $url : null;
    }
}
