<?php

namespace Modules\CRM\Services;

use App\Models\ContactFormSubmission;
use App\Models\User;
use App\Support\ModuleStatus;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use Modules\CRM\Models\CrmContactSubmissionLink;
use Modules\CRM\Models\CrmLead;
use RuntimeException;
use Throwable;

class ContactSubmissionLeadService
{
    private const LEAD_HANDLING_OPTIONS = ['default', 'automatic', 'disabled'];

    public function __construct(
        private readonly CrmRecordService $records,
        private readonly CrmSettingsService $settings
    ) {}

    public function automaticConversionEnabled(): bool
    {
        return $this->crmEnabled()
            && (bool) $this->settings->value('automation.contact_form_leads_enabled', true);
    }

    public function isQualified(ContactFormSubmission $submission): bool
    {
        $identity = $this->identity($submission);

        return filled($identity['email']) || filled($identity['phone']);
    }

    public function processAutomatic(ContactFormSubmission $submission): void
    {
        $handling = $this->effectiveLeadHandling($submission);

        if ($handling !== 'automatic') {
            $this->markAutomationStatus($submission->getKey(), 'skipped', 'Automatic lead creation is not enabled for this form.');

            return;
        }

        if (! $this->isQualified($submission)) {
            $this->markAutomationStatus($submission->getKey(), 'skipped', 'An email address or phone number was not provided.');

            return;
        }

        $link = CrmContactSubmissionLink::query()->firstOrCreate([
            'contact_form_submission_id' => $submission->getKey(),
        ]);
        $link->increment('attempts');
        $link->forceFill([
            'automation_status' => 'processing',
            'last_error' => null,
            'processed_at' => null,
        ])->save();

        $this->convert($submission, null, 'automatic');
    }

    public function markFailed(int $submissionId, Throwable $exception): void
    {
        $this->markAutomationStatus(
            $submissionId,
            'failed',
            Str::limit($exception->getMessage(), 1000, '')
        );
    }

    public function status(ContactFormSubmission $submission, ?User $viewer = null): array
    {
        $available = $this->crmEnabled();
        $handling = $this->leadHandling($submission);
        $effectiveHandling = $this->effectiveLeadHandling($submission);
        $link = CrmContactSubmissionLink::query()
            ->with('lead:id,lead_code,name,email,phone,status,assigned_to,created_by')
            ->where('contact_form_submission_id', $submission->getKey())
            ->first();

        if ($link?->lead) {
            $this->records->authorizeRecordAccess('leads', $link->lead, $viewer, true);
        }

        $qualified = $this->isQualified($submission);
        $recentlySubmitted = $submission->created_at?->greaterThanOrEqualTo(now()->subMinutes(10)) ?? false;
        $processingStatus = $link?->action
            ?? $link?->automation_status
            ?? match ($effectiveHandling) {
                'automatic' => $recentlySubmitted ? 'queued' : 'manual',
                'disabled' => 'skipped',
                default => 'manual',
            };

        return [
            'available' => $available,
            'lead_handling' => $handling,
            'effective_lead_handling' => $effectiveHandling,
            'automatic_enabled' => $effectiveHandling === 'automatic',
            'qualified' => $qualified,
            'conversion_allowed' => $qualified && $handling !== 'disabled',
            'processing_status' => $processingStatus,
            'attempts' => (int) ($link?->attempts ?? 0),
            'processed_at' => $link?->processed_at?->toIso8601String(),
            'failure_message' => $processingStatus === 'failed'
                ? 'Lead automation could not finish. You can safely retry it.'
                : null,
            'linked' => (bool) $link?->lead,
            'mode' => $link?->mode,
            'action' => $link?->action,
            'lead' => $link?->lead ? $this->leadSummary($link->lead) : null,
        ];
    }

    public function convert(
        ContactFormSubmission $submission,
        ?User $actor = null,
        string $mode = 'manual',
        array $overrides = []
    ): array {
        $this->ensureCrmEnabled();

        if ($mode === 'manual' && $this->leadHandling($submission) === 'disabled') {
            throw ValidationException::withMessages([
                'submission' => 'CRM lead creation is disabled for this form.',
            ]);
        }

        if (! $this->isQualified($submission)) {
            throw ValidationException::withMessages([
                'submission' => 'An email address or phone number is required before creating a CRM lead.',
            ]);
        }

        return DB::transaction(function () use ($submission, $actor, $mode, $overrides): array {
            $submission = ContactFormSubmission::query()
                ->whereKey($submission->getKey())
                ->lockForUpdate()
                ->firstOrFail();

            $existingLink = CrmContactSubmissionLink::query()
                ->with('lead')
                ->where('contact_form_submission_id', $submission->getKey())
                ->lockForUpdate()
                ->first();

            if ($existingLink?->lead) {
                if ($mode === 'manual') {
                    $this->records->authorizeRecordAccess('leads', $existingLink->lead, $actor);
                }

                $this->markAutomationStatus($submission->getKey(), $existingLink->action);

                return $this->result($existingLink);
            }

            $identity = $this->identity($submission);
            $identity['subject'] = filled($overrides['subject'] ?? null)
                ? trim((string) $overrides['subject'])
                : $identity['subject'];
            $lead = $this->findMatchingLead($identity);

            if ($lead && $mode === 'manual') {
                $this->records->authorizeRecordAccess('leads', $lead, $actor);
            }

            $action = $lead ? 'matched' : 'created';

            if (! $lead) {
                $lead = $this->records->create(
                    'leads',
                    $this->leadPayload($submission, $identity, $overrides),
                    $actor
                );
            }

            $lead->notes()->create([
                'note' => $this->submissionNote($submission, $action),
                'is_private' => true,
                'created_by' => $actor?->id,
                'updated_by' => $actor?->id,
            ]);

            $link = $existingLink ?? new CrmContactSubmissionLink;
            $link->fill([
                'contact_form_submission_id' => $submission->getKey(),
                'lead_id' => $lead->getKey(),
                'mode' => in_array($mode, ['automatic', 'manual'], true) ? $mode : 'manual',
                'action' => $action,
                'automation_status' => $action,
                'last_error' => null,
                'processed_at' => now(),
            ])->save();

            $link->setRelation('lead', $lead);

            return $this->result($link);
        });
    }

    private function leadHandling(ContactFormSubmission $submission): string
    {
        return in_array($submission->lead_handling, self::LEAD_HANDLING_OPTIONS, true)
            ? $submission->lead_handling
            : 'default';
    }

    private function effectiveLeadHandling(ContactFormSubmission $submission): string
    {
        $handling = $this->leadHandling($submission);

        if ($handling !== 'default') {
            return $handling;
        }

        return $this->automaticConversionEnabled() ? 'automatic' : 'manual';
    }

    private function markAutomationStatus(int $submissionId, string $status, ?string $error = null): void
    {
        CrmContactSubmissionLink::query()->updateOrCreate(
            ['contact_form_submission_id' => $submissionId],
            [
                'automation_status' => $status,
                'last_error' => $error,
                'processed_at' => now(),
            ]
        );
    }

    private function crmEnabled(): bool
    {
        return ModuleStatus::enabled('crm');
    }

    private function ensureCrmEnabled(): void
    {
        if (! $this->crmEnabled()) {
            throw new RuntimeException('The CRM module is not enabled.');
        }
    }

    private function identity(ContactFormSubmission $submission): array
    {
        $email = mb_strtolower($this->fieldValue(
            $submission,
            ['email', 'email address', 'mail', 'e mail'],
            ['email']
        ));
        $email = filter_var($email, FILTER_VALIDATE_EMAIL) ? $email : null;
        $phone = $this->normalizePhone($this->fieldValue(
            $submission,
            ['phone', 'phone number', 'mobile', 'mobile number', 'telephone', 'telephone number', 'contact number'],
            ['tel']
        ));

        return [
            'name' => $this->fieldValue($submission, ['full name', 'fullname', 'name']) ?: 'Customer enquiry',
            'email' => $email,
            'phone' => $phone,
            'company_name' => $this->fieldValue($submission, ['company', 'company name', 'organization']),
            'country' => $this->fieldValue($submission, ['country']) ?: data_get($submission->visitor_location, 'country'),
            'state' => $this->fieldValue($submission, ['state', 'region']) ?: data_get($submission->visitor_location, 'region'),
            'city' => $this->fieldValue($submission, ['city']) ?: data_get($submission->visitor_location, 'city'),
            'address' => $this->fieldValue($submission, ['address', 'office address']),
            'subject' => $this->fieldValue(
                $submission,
                ['subject', 'purpose', 'service', 'interested service', 'product']
            ) ?: $submission->form_name,
            'message' => $this->fieldValue(
                $submission,
                ['message', 'your message', 'details', 'description', 'comment'],
                ['textarea']
            ),
        ];
    }

    private function fieldValue(ContactFormSubmission $submission, array $names, array $types = []): string
    {
        $fields = collect(is_array($submission->fields) ? $submission->fields : []);
        $normalizedNames = collect($names)->map(fn (string $name): string => $this->normalizeFieldName($name));
        $normalizedTypes = collect($types)->map(fn (string $type): string => $this->normalizeFieldName($type));

        $field = $fields->first(function (mixed $field) use ($normalizedTypes): bool {
            return is_array($field)
                && $normalizedTypes->isNotEmpty()
                && $normalizedTypes->contains($this->normalizeFieldName((string) ($field['type'] ?? '')));
        });

        $field ??= $fields->first(function (mixed $field) use ($normalizedNames): bool {
            if (! is_array($field)) {
                return false;
            }

            $key = $this->normalizeFieldName((string) ($field['key'] ?? ''));
            $label = $this->normalizeFieldName((string) ($field['label'] ?? ''));

            return $normalizedNames->contains($key) || $normalizedNames->contains($label);
        });

        if (! is_array($field)) {
            return '';
        }

        $value = $field['value'] ?? '';

        if (is_array($value)) {
            return trim(implode(', ', array_filter(array_map('strval', $value))));
        }

        return trim((string) $value);
    }

    private function normalizeFieldName(string $value): string
    {
        return trim((string) preg_replace('/[^a-z0-9]+/', ' ', Str::lower($value)));
    }

    private function normalizePhone(string $phone): ?string
    {
        $digits = preg_replace('/\D+/', '', $phone);

        if (! $digits || strlen($digits) < 7) {
            return null;
        }

        return str_starts_with(trim($phone), '+') ? '+'.$digits : $digits;
    }

    private function findMatchingLead(array $identity): ?CrmLead
    {
        if ($identity['email']) {
            $lead = CrmLead::query()
                ->whereRaw('LOWER(email) = ?', [$identity['email']])
                ->latest('id')
                ->first();

            if ($lead) {
                return $lead;
            }
        }

        if (! $identity['phone']) {
            return null;
        }

        $digits = preg_replace('/\D+/', '', $identity['phone']);
        $suffix = substr($digits, -7);

        return CrmLead::query()
            ->whereNotNull('phone')
            ->where('phone', 'like', '%'.$suffix.'%')
            ->latest('id')
            ->limit(50)
            ->get()
            ->first(fn (CrmLead $lead): bool => $this->phonesMatch($lead->phone, $identity['phone']));
    }

    private function phonesMatch(?string $left, ?string $right): bool
    {
        $leftDigits = preg_replace('/\D+/', '', (string) $left);
        $rightDigits = preg_replace('/\D+/', '', (string) $right);

        return strlen($leftDigits) >= 7
            && strlen($rightDigits) >= 7
            && (str_ends_with($leftDigits, $rightDigits) || str_ends_with($rightDigits, $leftDigits));
    }

    private function leadPayload(ContactFormSubmission $submission, array $identity, array $overrides = []): array
    {
        $intent = Str::lower($submission->form_name.' '.$identity['subject'].' '.$submission->source_url);
        $highIntent = Str::contains($intent, ['quote', 'order', 'bulk', 'wholesale', 'consultation']);
        $followUpHours = max(0, min((int) $this->settings->value('automation.contact_form_follow_up_hours', 24), 720));

        return array_filter([
            'name' => $identity['name'],
            'company_name' => $identity['company_name'],
            'email' => $identity['email'],
            'phone' => $identity['phone'],
            'country' => $identity['country'],
            'state' => $identity['state'],
            'city' => $identity['city'],
            'address' => $identity['address'],
            'subject' => $identity['subject'],
            'assigned_to' => filled($overrides['assigned_to'] ?? null)
                ? (int) $overrides['assigned_to']
                : null,
            'source' => 'website',
            'priority' => $highIntent ? 'high' : 'medium',
            'description' => $identity['message'] ?: 'Website contact form enquiry.',
            'interested_module' => $this->interestedModule($intent),
            'lead_score' => $highIntent ? 60 : 40,
            'quality_rating' => $highIntent ? 'warm' : 'cold',
            'follow_up_at' => $followUpHours > 0 ? now()->addHours($followUpHours) : null,
            'metadata' => [
                'origin' => 'contact_form',
                'contact_form_submission_id' => $submission->getKey(),
                'form_name' => $submission->form_name,
                'source_url' => $submission->source_url,
                'visitor_location' => $submission->visitor_location,
                'tracking' => $this->trackingData($submission->source_url),
            ],
        ], fn (mixed $value): bool => $value !== null && $value !== '');
    }

    private function trackingData(?string $sourceUrl): array
    {
        if (! filled($sourceUrl)) {
            return [];
        }

        $query = parse_url($sourceUrl, PHP_URL_QUERY);

        if (! is_string($query) || $query === '') {
            return [];
        }

        parse_str($query, $parameters);

        return collect(['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content'])
            ->mapWithKeys(function (string $key) use ($parameters): array {
                $value = $parameters[$key] ?? null;

                return is_scalar($value) && filled((string) $value)
                    ? [$key => Str::limit(trim((string) $value), 190, '')]
                    : [];
            })
            ->all();
    }

    private function interestedModule(string $intent): ?string
    {
        $keywords = [
            'wholesale' => 'wholesale',
            'bulk' => 'bulk_order',
            'custom' => 'custom_order',
            'return' => 'after_sales',
            'warranty' => 'after_sales',
            'product' => 'product_inquiry',
        ];

        foreach ($keywords as $keyword => $service) {
            if (Str::contains($intent, $keyword)) {
                return $service;
            }
        }

        return null;
    }

    private function submissionNote(ContactFormSubmission $submission, string $action): string
    {
        $prefix = $action === 'matched'
            ? 'A new website submission was matched to this existing lead.'
            : 'This lead was created automatically from a website submission.';

        return collect([
            $prefix,
            'Form: '.$submission->form_name,
            'Submission #'.$submission->getKey(),
            filled($submission->source_url) ? 'Source: '.$submission->source_url : null,
        ])->filter()->implode("\n");
    }

    private function result(CrmContactSubmissionLink $link): array
    {
        return [
            'linked' => true,
            'mode' => $link->mode,
            'action' => $link->action,
            'processing_status' => $link->action,
            'lead' => $this->leadSummary($link->lead),
        ];
    }

    private function leadSummary(CrmLead $lead): array
    {
        return [
            'id' => $lead->getKey(),
            'lead_code' => $lead->lead_code,
            'name' => $lead->name,
            'email' => $lead->email,
            'phone' => $lead->phone,
            'status' => $lead->status,
            'assigned_to' => $lead->assigned_to,
        ];
    }
}
