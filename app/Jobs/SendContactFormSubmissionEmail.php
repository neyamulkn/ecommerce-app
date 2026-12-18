<?php

namespace App\Jobs;

use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Str;

class SendContactFormSubmissionEmail implements ShouldQueue
{
    use Queueable;

    public int $tries = 3;

    public int $timeout = 30;

    public function __construct(
        public readonly string $recipient,
        public readonly string $subject,
        public readonly string $formName,
        public readonly array $fields,
        public readonly string $submittedAt,
        public readonly array $context = []
    ) {}

    public function handle(): void
    {
        $siteSettings = site_settings('site_settings', [], null, true);
        $siteName = data_get($siteSettings, 'site_name') ?: config('app.name', 'Website');
        $emailLogo = trim((string) data_get($siteSettings, 'email_logo', ''));

        if ($emailLogo !== '' && ! filter_var($emailLogo, FILTER_VALIDATE_URL)) {
            $emailLogo = asset(ltrim($emailLogo, '/'));
        }

        Mail::send('emails.contact-form-submission', [
            'formName' => $this->formName,
            'fields' => $this->fields,
            'submittedAt' => Carbon::parse($this->submittedAt)
                ->timezone(business_timezone())
                ->format('d M Y, h:i A'),
            'siteName' => $siteName,
            'emailLogo' => $emailLogo,
            'customer' => $this->customerSummary(),
            'visit' => $this->visitSummary(),
        ], function ($message): void {
            $message
                ->to($this->recipient)
                ->subject($this->subject.' - '.config('app.name', 'Website'));
        });
    }

    private function customerSummary(): array
    {
        return [
            'name' => $this->fieldValue(['full_name', 'fullname', 'name']) ?: 'Website visitor',
            'email' => $this->fieldValue(['email']),
            'phone' => $this->fieldValue(['phone', 'mobile', 'telephone']),
        ];
    }

    private function visitSummary(): array
    {
        $context = isset($this->context) ? $this->context : [];
        $location = collect([
            data_get($context, 'visitor_location.city'),
            data_get($context, 'visitor_location.region'),
            data_get($context, 'visitor_location.country_code'),
        ])->filter()->unique()->implode(', ');
        $timezone = data_get($context, 'visitor_location.timezone');
        $language = collect([
            $context['locale'] ?? null,
            data_get($context, 'visitor_location.browser_language'),
        ])->filter()->unique()->implode(' / ');

        return [
            'location' => $location ?: $timezone,
            'timezone' => $timezone,
            'language' => $language,
            'ip' => $context['visitor_ip'] ?? null,
            'source_url' => $context['source_url'] ?? null,
            'user_agent' => Str::limit((string) ($context['user_agent'] ?? ''), 180),
        ];
    }

    private function fieldValue(array $patterns): string
    {
        foreach ($this->fields as $field) {
            $searchable = strtolower((string) (($field['key'] ?? '').' '.($field['label'] ?? '')));
            if (! collect($patterns)->contains(fn (string $pattern): bool => str_contains($searchable, $pattern))) {
                continue;
            }

            $value = $field['value'] ?? '';

            return is_array($value) ? implode(', ', $value) : trim((string) $value);
        }

        return '';
    }
}
