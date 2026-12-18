<?php

namespace App\Services;

use App\Contracts\Inbox\WorkspaceContext;
use App\Models\NotificationDelivery;
use App\Models\NotificationTemplate;
use App\Support\EmailBrand;
use App\Support\RichTextSanitizer;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class NotificationTemplateService
{
    private const CACHE_PREFIX = 'notification-template:';

    private const DESIGN_KEY = 'notification_email_design';

    public function __construct(private readonly WorkspaceContext $workspace) {}

    /** @return array{subject: string, html: string}|null */
    public function renderEmail(NotificationDelivery $delivery): ?array
    {
        $key = trim((string) $this->payloadValue($delivery, 'email_template_key'));

        if ($key === '') {
            return null;
        }

        $template = $this->findActive($key);
        $variant = $template?->emailVariant;

        if (! $variant) {
            return null;
        }

        $values = $this->templateValues($delivery);
        $subject = trim(strip_tags($this->replaceVariables((string) $variant->subject, $values)));
        $design = $this->design();
        $values['email_header'] = RichTextSanitizer::sanitize($this->replaceVariables($design['header'], $values));
        $values['email_footer'] = RichTextSanitizer::sanitize($this->replaceVariables($design['footer'], $values));

        $body = RichTextSanitizer::sanitize($this->replaceVariables($variant->body, $values));
        $brand = EmailBrand::details();

        return [
            'subject' => $subject !== '' ? $subject : ($delivery->notification->title ?: config('app.name', 'Notification')),
            'html' => view('emails.notification', [
                ...$brand,
                'title' => $delivery->notification->title ?: $brand['siteName'],
                'content' => $body,
            ])->render(),
        ];
    }

    /** @return array{header: string, footer: string, variables: array<int, string>, preview_header: string, preview_footer: string} */
    public function design(): array
    {
        $saved = site_settings(self::DESIGN_KEY, [], null, true);
        $design = [
            'header' => (string) data_get($saved, 'header', $this->defaultDesign()['header']),
            'footer' => (string) data_get($saved, 'footer', $this->defaultDesign()['footer']),
            'variables' => $this->designVariables(),
        ];

        return [
            ...$design,
            'preview_header' => $this->renderDesignPreview($design['header']),
            'preview_footer' => $this->renderDesignPreview($design['footer']),
        ];
    }

    /** @return array{header: string, footer: string, variables: array<int, string>, preview_header: string, preview_footer: string} */
    public function updateDesign(array $data): array
    {
        SiteSettingService::updateOrCreate(self::DESIGN_KEY, [
            'header' => (string) ($data['header'] ?? ''),
            'footer' => (string) ($data['footer'] ?? ''),
        ]);

        return $this->design();
    }

    public function forget(string $key, ?string $workspaceKey = null): void
    {
        Cache::forget($this->cacheKey($key, $workspaceKey));
    }

    public function paginate(?string $module = null, int $perPage = 20): LengthAwarePaginator
    {
        return NotificationTemplate::query()
            ->select(['id', 'workspace_key', 'key', 'module', 'name', 'description', 'variables', 'is_active', 'updated_at'])
            ->with(['emailVariant:id,notification_template_id,subject,body,default_subject,default_body,is_active'])
            ->where('workspace_key', $this->workspace->key())
            ->where('is_active', true)
            ->whereHas('emailVariant', fn ($query) => $query->where('is_active', true))
            ->when(filled($module), fn ($query) => $query->where('module', $module))
            ->orderBy('module')
            ->orderBy('name')
            ->paginate(min(max($perPage, 1), 50));
    }

    public function update(NotificationTemplate $template, array $data): NotificationTemplate
    {
        abort_unless($template->workspace_key === $this->workspace->key(), 404);

        DB::transaction(function () use ($template, $data): void {
            $variant = $template->emailVariant()->firstOrNew([
                'channel' => 'email',
            ]);
            $variant->fill([
                'workspace_key' => $template->workspace_key,
                'subject' => $data['subject'],
                'body' => $data['body'],
                'default_subject' => $variant->default_subject ?? $data['subject'],
                'default_body' => $variant->default_body ?? $data['body'],
                'is_active' => true,
            ])->save();
        });

        $this->forget($template->key, $template->workspace_key);

        return $template->refresh()->load('emailVariant');
    }

    /**
     * A plain-text message (SMS, WhatsApp) with its {{variables}} filled in, including the site details.
     * Nothing is HTML-escaped: the text is never shown as HTML.
     */
    public function fillText(string $text, array $variables): string
    {
        $brand = EmailBrand::details();
        $values = collect([
            ...$variables,
            'site_name' => $brand['siteName'],
            'site_url' => $brand['siteUrl'],
            'contact_email' => $brand['contactEmail'],
            'contact_phone' => $brand['contactPhone'],
        ])
            ->filter(fn (mixed $value): bool => is_scalar($value) || $value === null)
            ->mapWithKeys(fn (mixed $value, string $name): array => [$this->normalizeVariableName($name) => (string) ($value ?? '')])
            ->all();

        // Lines and gaps left empty by a variable that does not apply are dropped.
        $text = trim(strip_tags($this->replaceVariables($text, $values)));

        return trim((string) preg_replace(['/\n{2,}/', '/[ \t]{2,}/'], ["\n", ' '], $text));
    }

    public function sanitizeBody(?string $body): string
    {
        $tokens = [];
        $protected = preg_replace_callback(
            '/\{\{\s*([a-zA-Z0-9_.-]+)\s*\}\}/',
            function (array $match) use (&$tokens): string {
                $marker = 'NOTIFICATIONTEMPLATEVARIABLE'.count($tokens);
                $tokens[$marker] = $match[0];

                return $marker;
            },
            (string) $body
        );

        return strtr(RichTextSanitizer::sanitize($protected), $tokens);
    }

    private function findActive(string $key): ?NotificationTemplate
    {
        return Cache::rememberForever(
            $this->cacheKey($key),
            fn (): ?NotificationTemplate => NotificationTemplate::query()
                ->select(['id', 'workspace_key', 'key', 'variables'])
                ->with(['emailVariant' => fn ($query) => $query
                    ->select(['id', 'notification_template_id', 'subject', 'body'])
                    ->where('is_active', true)])
                ->where('workspace_key', $this->workspace->key())
                ->where('key', $key)
                ->where('is_active', true)
                ->first()
        );
    }

    private function templateValues(NotificationDelivery $delivery): array
    {
        $brand = EmailBrand::details();
        $data = (array) $this->payloadValue($delivery, 'email_template_data');
        $notificationData = $delivery->notification->data ?? [];
        $values = [];

        foreach ([...$notificationData, ...$data] as $name => $value) {
            if (is_scalar($value) || $value === null) {
                $values[$this->normalizeVariableName((string) $name)] = $value;
            }
        }

        $values = [
            ...$values,
            'site_name' => $brand['siteName'],
            'site_url' => $brand['siteUrl'],
            'logo_url' => $brand['emailLogo'],
            'primary_color' => $brand['primaryColor'],
            'contact_email' => $brand['contactEmail'],
            'contact_phone' => $brand['contactPhone'],
            'office_address' => $brand['officeAddress'],
            'title' => $delivery->notification->title,
            'message' => $delivery->notification->message,
            'recipient_name' => $values['recipient_name'] ?? $delivery->user?->name,
            'recipient_email' => $delivery->user?->email,
            'action_url' => $this->actionUrl($delivery),
            'current_year' => now(business_timezone())->year,
        ];

        $escaped = collect($values)->mapWithKeys(fn (mixed $value, string $name): array => [
            $name => e((string) ($value ?? '')),
        ])->all();

        $escaped['site_logo'] = $brand['emailLogo'] !== ''
            ? '<img src="'.e($brand['emailLogo']).'" alt="'.e($brand['siteName']).'" style="max-width:160px">'
            : '<strong>'.e($brand['siteName']).'</strong>';

        return $escaped;
    }

    private function replaceVariables(string $template, array $values): string
    {
        return (string) preg_replace_callback(
            '/\{\{\s*([a-zA-Z0-9_.-]+)\s*\}\}/',
            fn (array $match): string => (string) ($values[$this->normalizeVariableName($match[1])] ?? ''),
            $template
        );
    }

    private function normalizeVariableName(string $name): string
    {
        return str($name)->snake()->toString();
    }

    private function actionUrl(NotificationDelivery $delivery): string
    {
        $path = Arr::get($delivery->notification->data ?? [], 'action_url')
            ?: Arr::get($delivery->notification->data ?? [], 'route');

        return $path ? url($path) : '';
    }

    private function payloadValue(NotificationDelivery $delivery, string $key): mixed
    {
        return Arr::get($delivery->payload ?? [], $key)
            ?? Arr::get($delivery->notification->data ?? [], $key);
    }

    private function cacheKey(string $key, ?string $workspaceKey = null): string
    {
        return self::CACHE_PREFIX.sha1(($workspaceKey ?? $this->workspace->key()).'|'.$key);
    }

    /** @return array{header: string, footer: string} */
    private function defaultDesign(): array
    {
        return [
            'header' => '<p><a href="{{site_url}}">{{site_logo}}</a></p><hr>',
            'footer' => '<hr><p><strong>{{site_name}}</strong><br><a href="mailto:{{contact_email}}">{{contact_email}}</a><br><a href="tel:{{contact_phone}}">{{contact_phone}}</a><br>{{office_address}}</p><p>&copy; {{current_year}} {{site_name}}</p>',
        ];
    }

    /** @return array<int, string> */
    private function designVariables(): array
    {
        return ['site_logo', 'site_name', 'site_url', 'logo_url', 'contact_email', 'contact_phone', 'office_address', 'current_year'];
    }

    private function renderDesignPreview(string $html): string
    {
        $brand = EmailBrand::details();
        $values = [
            'site_name' => e($brand['siteName']),
            'site_url' => e($brand['siteUrl']),
            'logo_url' => e($brand['emailLogo']),
            'contact_email' => e($brand['contactEmail']),
            'contact_phone' => e($brand['contactPhone']),
            'office_address' => e($brand['officeAddress']),
            'current_year' => (string) now(business_timezone())->year,
            'site_logo' => $brand['emailLogo'] !== ''
                ? '<img src="'.e($brand['emailLogo']).'" alt="'.e($brand['siteName']).'" style="max-width:160px">'
                : '<strong>'.e($brand['siteName']).'</strong>',
        ];

        return RichTextSanitizer::sanitize($this->replaceVariables($html, $values));
    }
}
