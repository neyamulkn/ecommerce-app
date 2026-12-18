<?php

namespace App\Services;

use App\Events\NotificationDeliveryStatusChanged;
use App\Exceptions\RetryableDeliveryException;
use App\Models\CommunicationAccount;
use App\Models\CommunicationProviderTemplate;
use App\Models\NotificationDelivery;
use App\Services\Communication\CommunicationSender;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Support\Arr;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Blade;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Facades\View;
use Illuminate\Support\Str;
use Symfony\Component\Mailer\Exception\TransportExceptionInterface;
use Throwable;

class NotificationDeliveryService
{
    public function __construct(
        private readonly NotificationSettingsService $settings,
        private readonly CommunicationAccountService $accounts,
        private readonly NotificationTemplateService $templates,
        private readonly CommunicationProviderTemplateService $providerTemplates,
        private readonly WhatsAppTemplateParameterService $whatsAppParameters,
        private readonly CommunicationSender $sender,
    ) {}

    public function send(int $deliveryId): void
    {
        $lock = Cache::lock("notification-delivery:{$deliveryId}", 120);

        if (! $lock->get()) {
            throw new RetryableDeliveryException('This notification delivery is already being processed.');
        }

        try {
            $this->sendLocked($deliveryId);
        } finally {
            $lock->release();
        }
    }

    private function sendLocked(int $deliveryId): void
    {
        $delivery = NotificationDelivery::query()
            ->with(['notification', 'user'])
            ->find($deliveryId);

        if (! $delivery || ! $delivery->notification) {
            return;
        }

        if ($delivery->status === NotificationDelivery::STATUS_SENT) {
            return;
        }

        $delivery->increment('attempts');

        try {
            match ($delivery->channel) {
                'email' => $this->sendEmail($delivery),
                'sms' => $this->sendSms($delivery),
                'conversations', 'whatsapp' => $this->sendWhatsApp($delivery),
                'slack' => $this->sendSlack($delivery),
                'push' => $this->sendPush($delivery),
                default => $this->skip($delivery, "Unsupported notification channel [{$delivery->channel}]."),
            };
        } catch (Throwable $exception) {
            $retryable = $exception instanceof RetryableDeliveryException || $exception instanceof ConnectionException || $exception instanceof TransportExceptionInterface;
            $this->fail($delivery, $exception->getMessage(), ! $retryable);

            if ($retryable) {
                throw $exception;
            }
        }
    }

    private function sendEmail(NotificationDelivery $delivery): void
    {
        $to = $this->recipientEmails($delivery);

        if ($to === []) {
            $this->skip($delivery, 'Recipient email address is missing.');

            return;
        }

        $accounts = $this->deliveryAccounts($delivery);

        if ($accounts->isEmpty() && ! $this->accounts->hasDefaultMailConfig()) {
            $this->fail($delivery, 'No active email sender is available. Configure a System default account.', true);

            return;
        }

        $managedTemplate = $this->templates->renderEmail($delivery);
        $subject = $managedTemplate['subject'] ?? (
            $this->payloadValue($delivery, 'email_subject')
            ?: $delivery->notification->title
            ?: config('app.name', 'Notification')
        );
        $html = $managedTemplate['html'] ?? $this->emailHtml($delivery);
        $unsubscribeUrl = $this->payloadValue($delivery, 'email_list_unsubscribe_url');
        $unsubscribeUrl = is_string($unsubscribeUrl) && filter_var($unsubscribeUrl, FILTER_VALIDATE_URL)
            ? $unsubscribeUrl
            : null;
        $attachments = $this->emailAttachments($delivery);
        $usage = (string) ($this->payloadValue($delivery, 'notification_usage') ?: 'transactional');

        $account = $this->sender->email($accounts, $html, function ($message) use ($subject, $to, $unsubscribeUrl, $attachments): void {
            $message->to($to)->subject($subject);

            foreach ($attachments as $attachment) {
                $message->attachData($attachment['contents'], $attachment['name'], array_filter(['mime' => $attachment['mime']]));
            }

            if ($unsubscribeUrl) {
                $message->getHeaders()->addTextHeader('List-Unsubscribe', '<'.$unsubscribeUrl.'>');
                $message->getHeaders()->addTextHeader('List-Unsubscribe-Post', 'List-Unsubscribe=One-Click');
            }
        }, serverFallback: $usage !== 'marketing');

        $this->recordAccount($delivery, $account);
        $this->markSent($delivery);
    }

    private function sendSms(NotificationDelivery $delivery): void
    {
        $accounts = $this->deliveryAccounts($delivery);

        if ($accounts->isEmpty()) {
            $this->skip($delivery, 'SMS channel is not configured.');

            return;
        }

        $to = $this->payloadValue($delivery, 'sms_to') ?: $delivery->user?->phone;

        if (! $to) {
            $this->skip($delivery, 'Recipient phone number is missing.');

            return;
        }

        // A failure is thrown: rate limits and outages as retryable, anything else as final.
        $sent = $this->sender->sms($accounts, (string) $to, $this->textMessage($delivery));

        $this->recordAccount($delivery, $sent['account']);
        $this->markSent($delivery, $sent['message_id']);
    }

    private function sendWhatsApp(NotificationDelivery $delivery): void
    {
        $to = $this->payloadValue($delivery, 'whatsapp_to') ?: $this->payloadValue($delivery, 'sms_to') ?: $delivery->user?->phone;

        if (! $to) {
            $this->skip($delivery, 'Recipient WhatsApp number is missing.');

            return;
        }

        $account = $this->accountFor($delivery);

        if ($account) {
            $this->sendWhatsAppViaAccount($delivery, $account, $to);

            return;
        }

        $this->skip($delivery, 'WhatsApp channel is not configured.');
    }

    private function sendWhatsAppViaAccount(NotificationDelivery $delivery, CommunicationAccount $account, string $to): void
    {
        $settings = $this->accounts->runtimeConfig($account);
        if ($account->provider !== 'meta_cloud') {
            $this->skip($delivery, "WhatsApp provider [{$account->provider}] is not implemented.");

            return;
        }

        $phoneNumberId = (string) data_get($settings, 'phone_number_id');
        $token = (string) data_get($settings, 'access_token');
        if (! $phoneNumberId || ! $token) {
            $this->skip($delivery, 'WhatsApp credentials are incomplete.');

            return;
        }

        $apiVersion = (string) data_get(
            $settings,
            'api_version',
            config('services.meta.graph_api_version', 'v23.0')
        );
        $response = Http::withToken($token)
            ->post("https://graph.facebook.com/{$apiVersion}/{$phoneNumberId}/messages", $this->whatsAppPayload($delivery, $account, $settings, $to));

        if ($response->failed()) {
            $this->handleProviderFailure($delivery, $response->status(), $response->body());

            return;
        }

        $this->markSent($delivery, data_get($response->json(), 'messages.0.id'));
    }

    private function whatsAppPayload(NotificationDelivery $delivery, CommunicationAccount $account, array $settings, string $to): array
    {
        $usage = (string) ($this->payloadValue($delivery, 'notification_usage') ?: 'transactional');
        $templateName = trim((string) $this->payloadValue($delivery, 'whatsapp_template'));
        $template = $templateName !== ''
            ? $this->providerTemplates->resolveApproved($account, $templateName)
            : $this->providerTemplates->resolveApproved($account);

        if ($templateName !== '' && ! $template) {
            throw new \RuntimeException("Approved WhatsApp template [{$templateName}] was not found for this sender.");
        }

        if (! $template && $usage !== 'marketing') {
            return [
                'messaging_product' => 'whatsapp',
                'to' => $to,
                'type' => 'text',
                'text' => ['preview_url' => false, 'body' => $this->textMessage($delivery)],
            ];
        }

        if (! $template) {
            throw new \RuntimeException('An approved Meta template is required for WhatsApp marketing messages.');
        }

        $format = $this->whatsAppParameters->normalizeFormat($template->parameter_format, (string) $template->body);
        $values = (array) $this->payloadValue($delivery, 'whatsapp_template_parameters');
        if ($values === []) {
            $values = $this->defaultWhatsAppTemplateValues($delivery, $template, $format);
        }
        $keys = $this->whatsAppParameters->variableKeys((string) $template->body, $format);
        if ($format === WhatsAppTemplateParameterService::NAMED
            && array_is_list($values)
            && count($values) === count($keys)) {
            $values = array_combine($keys, $values) ?: [];
        }
        $parameters = $this->whatsAppParameters->sendParameters((string) $template->body, $values, $format);
        $templatePayload = [
            'name' => $template->name,
            'language' => ['code' => (string) ($this->payloadValue($delivery, 'whatsapp_language') ?: $template->language ?: data_get($settings, 'language', 'en_US'))],
        ];
        if ($parameters !== []) {
            $templatePayload['components'] = [['type' => 'body', 'parameters' => $parameters]];

            if ($template->category === 'authentication') {
                $templatePayload['components'][] = [
                    'type' => 'button',
                    'sub_type' => 'url',
                    'index' => '0',
                    'parameters' => [[
                        'type' => 'text',
                        'text' => (string) $parameters[0]['text'],
                    ]],
                ];
            }
        }

        return ['messaging_product' => 'whatsapp', 'to' => $to, 'type' => 'template', 'template' => $templatePayload];
    }

    private function defaultWhatsAppTemplateValues(
        NotificationDelivery $delivery,
        CommunicationProviderTemplate $template,
        string $format,
    ): array {
        $keys = $this->whatsAppParameters->variableKeys((string) $template->body, $format);

        if ($format === WhatsAppTemplateParameterService::POSITIONAL && count($keys) === 1) {
            return [$this->textMessage($delivery)];
        }

        $values = [
            'title' => (string) ($delivery->notification->title ?: ''),
            'message' => (string) ($delivery->notification->message ?: ''),
            'notification_message' => $this->textMessage($delivery),
            'recipient_name' => (string) ($delivery->user?->name ?: ''),
            'action_url' => (string) ($this->actionUrl($delivery) ?: ''),
        ];

        return array_intersect_key($values, array_flip($keys));
    }

    private function sendSlack(NotificationDelivery $delivery): void
    {
        if (! $this->settings->isChannelConfigured('slack')) {
            $this->skip($delivery, 'Slack channel is not configured.');

            return;
        }

        $settings = $this->settings->all(true);
        $payload = [
            'text' => $this->textMessage($delivery),
            'username' => data_get($settings, 'slack.bot_name') ?: config('app.name'),
        ];

        if (filled(data_get($settings, 'slack.default_channel'))) {
            $payload['channel'] = data_get($settings, 'slack.default_channel');
        }

        $response = Http::post(data_get($settings, 'slack.webhook_url'), $payload);

        if ($response->failed()) {
            $this->handleProviderFailure($delivery, $response->status(), $response->body());

            return;
        }

        $this->markSent($delivery);
    }

    private function sendPush(NotificationDelivery $delivery): void
    {
        if (! $this->settings->isChannelConfigured('push')) {
            $this->skip($delivery, 'Push channel is not configured.');

            return;
        }

        $tokens = $this->pushTokens($delivery);

        if ($tokens === []) {
            $this->skip($delivery, 'Recipient push token is missing.');

            return;
        }

        $settings = $this->settings->all(true);
        $serverKey = (string) data_get($settings, 'push.server_key');
        $response = Http::withHeaders([
            'Authorization' => "key={$serverKey}",
            'Content-Type' => 'application/json',
        ])->post('https://fcm.googleapis.com/fcm/send', [
            'registration_ids' => $tokens,
            'notification' => [
                'title' => $delivery->notification->title,
                'body' => $delivery->notification->message,
            ],
            'data' => $delivery->notification->data ?? [],
        ]);

        if ($response->failed()) {
            $this->handleProviderFailure($delivery, $response->status(), $response->body());

            return;
        }

        $this->markSent($delivery, data_get($response->json(), 'multicast_id'));
    }

    private function payloadValue(NotificationDelivery $delivery, string $key): mixed
    {
        return Arr::get($delivery->payload ?? [], $key)
            ?? Arr::get($delivery->notification->data ?? [], $key);
    }

    private function accountFor(NotificationDelivery $delivery): ?CommunicationAccount
    {
        $usage = (string) ($this->payloadValue($delivery, 'notification_usage') ?: 'transactional');
        $preferredId = (int) ($this->payloadValue($delivery, 'sender_account_id') ?: $delivery->communication_account_id);
        $channel = $delivery->channel === 'conversations' ? 'whatsapp' : $delivery->channel;
        $locked = (bool) $this->payloadValue($delivery, 'sender_account_locked');
        $account = $locked && $preferredId
            ? $this->accounts->resolveCampaignSender($channel, $preferredId)
            : $this->accounts->resolve($channel, $usage, $preferredId ?: null);

        $this->recordAccount($delivery, $account);

        return $account;
    }

    /** The delivery's sender first, then the accounts to fall back on. */
    private function deliveryAccounts(NotificationDelivery $delivery): Collection
    {
        $usage = (string) ($this->payloadValue($delivery, 'notification_usage') ?: 'transactional');
        $preferredId = (int) ($this->payloadValue($delivery, 'sender_account_id') ?: $delivery->communication_account_id);

        return $this->sender->candidates(
            $delivery->channel,
            $usage,
            $preferredId ?: null,
            (bool) $this->payloadValue($delivery, 'sender_account_locked'),
        );
    }

    private function recordAccount(NotificationDelivery $delivery, ?CommunicationAccount $account): void
    {
        if ($account && ($delivery->communication_account_id !== $account->id || $delivery->provider !== $account->provider)) {
            $delivery->update(['communication_account_id' => $account->id, 'provider' => $account->provider]);
        }
    }

    /**
     * Stored files to attach, from the `email_attachments` payload: [{disk, path, name}].
     * A file that no longer exists is left out so the rest of the email still goes.
     *
     * @return array<int, array{name: string, contents: string, mime: ?string}>
     */
    private function emailAttachments(NotificationDelivery $delivery): array
    {
        return collect((array) $this->payloadValue($delivery, 'email_attachments'))
            ->filter(fn (mixed $file): bool => is_array($file) && filled($file['disk'] ?? null) && filled($file['path'] ?? null))
            ->map(function (array $file) use ($delivery): ?array {
                $disk = (string) $file['disk'];
                $path = (string) $file['path'];

                try {
                    $storage = Storage::disk($disk);
                    $contents = $storage->exists($path) ? $storage->get($path) : null;
                } catch (Throwable) {
                    $contents = null;
                }

                if ($contents === null) {
                    Log::warning('Notification email attachment is missing.', ['delivery_id' => $delivery->id, 'disk' => $disk, 'path' => $path]);

                    return null;
                }

                return [
                    'name' => (string) ($file['name'] ?? '') ?: basename($path),
                    'contents' => $contents,
                    'mime' => rescue(fn () => $storage->mimeType($path) ?: null, null, false),
                ];
            })
            ->filter()
            ->values()
            ->all();
    }

    private function recipientEmails(NotificationDelivery $delivery): array
    {
        $to = $this->payloadValue($delivery, 'email_to')
            ?: $this->payloadValue($delivery, 'to_email')
            ?: $delivery->user?->email;

        return collect(is_array($to) ? $to : [$to])
            ->map(fn (mixed $email): string => trim((string) $email))
            ->filter()
            ->unique()
            ->values()
            ->all();
    }

    private function emailHtml(NotificationDelivery $delivery): string
    {
        $html = $this->payloadValue($delivery, 'email_html');

        if (is_string($html) && trim($html) !== '') {
            return $html;
        }

        $template = (string) ($this->payloadValue($delivery, 'email_template') ?: '');

        if ($template !== '' && View::exists($template)) {
            return View::make($template, $this->emailTemplateData($delivery))->render();
        }

        $moduleTemplatePath = $this->moduleEmailTemplatePath($delivery, $template);

        if ($moduleTemplatePath) {
            return View::file($moduleTemplatePath, $this->emailTemplateData($delivery))->render();
        }

        if ($this->looksLikeInlineTemplate($template)) {
            return Blade::render($template, $this->emailTemplateData($delivery));
        }

        return $this->htmlMessage($delivery);
    }

    private function moduleEmailTemplatePath(NotificationDelivery $delivery, string $template): ?string
    {
        if ($template === '') {
            return null;
        }

        $module = (string) ($this->payloadValue($delivery, 'email_module') ?: '');
        $view = $template;

        if (str_contains($template, '::')) {
            [$module, $view] = explode('::', $template, 2);
        }

        if ($module === '' || $view === '' || ! $this->isSafeViewName($view)) {
            return null;
        }

        $modulePath = $this->moduleViewPath($module);

        if (! $modulePath) {
            return null;
        }

        $viewPath = str_replace('.', DIRECTORY_SEPARATOR, $view);
        $path = $modulePath.DIRECTORY_SEPARATOR.$viewPath.'.blade.php';

        return File::isFile($path) ? $path : null;
    }

    private function moduleViewPath(string $module): ?string
    {
        $module = trim($module);
        $modulesRoot = base_path('Modules');

        if ($module === '' || ! File::isDirectory($modulesRoot)) {
            return null;
        }

        $candidates = collect([
            $module,
            Str::studly(str_replace(['_', '-'], ' ', $module)),
            str_replace(['_', '-'], '', Str::studly($module)),
        ])
            ->map(fn (string $name): string => trim($name))
            ->filter()
            ->unique()
            ->values();

        foreach (File::directories($modulesRoot) as $directory) {
            $name = basename($directory);

            if ($candidates->contains(fn (string $candidate): bool => strcasecmp($candidate, $name) === 0)) {
                $viewPath = $directory.DIRECTORY_SEPARATOR.'Resources'.DIRECTORY_SEPARATOR.'views';

                return File::isDirectory($viewPath) ? $viewPath : null;
            }
        }

        return null;
    }

    private function isSafeViewName(string $view): bool
    {
        return $view !== ''
            && ! str_contains($view, '..')
            && ! str_starts_with($view, '/')
            && ! str_starts_with($view, '\\');
    }

    private function looksLikeInlineTemplate(string $template): bool
    {
        $template = trim($template);

        return $template !== ''
            && (
                str_contains($template, '<')
                || str_contains($template, '{{')
                || str_contains($template, '@')
                || str_contains($template, "\n")
            );
    }

    private function emailTemplateData(NotificationDelivery $delivery): array
    {
        return [
            ...((array) $this->payloadValue($delivery, 'email_template_data')),
            'notification' => $delivery->notification,
            'delivery' => $delivery,
            'user' => $delivery->user,
            'data' => $delivery->notification->data ?? [],
            'title' => $delivery->notification->title,
            'message' => $delivery->notification->message,
            'actionUrl' => $this->actionUrl($delivery),
        ];
    }

    private function pushTokens(NotificationDelivery $delivery): array
    {
        $tokens = $this->payloadValue($delivery, 'push_tokens');
        $userToken = Arr::get((array) $tokens, (string) $delivery->user_id);

        if ($userToken) {
            $tokens = [$userToken];
        }

        if (! $tokens) {
            $tokens = $this->payloadValue($delivery, 'push_token');
        }

        return collect(is_array($tokens) ? $tokens : [$tokens])
            ->map(fn (mixed $token): string => trim((string) $token))
            ->filter()
            ->unique()
            ->values()
            ->all();
    }

    private function htmlMessage(NotificationDelivery $delivery): string
    {
        $title = e($delivery->notification->title ?: config('app.name', 'Notification'));
        $message = nl2br(e($delivery->notification->message ?: ''));
        $url = $this->actionUrl($delivery);

        $html = "<h2>{$title}</h2>";

        if ($message !== '') {
            $html .= "<p>{$message}</p>";
        }

        if ($url) {
            $html .= '<p><a href="'.e($url).'">View details</a></p>';
        }

        return $html;
    }

    private function actionUrl(NotificationDelivery $delivery): ?string
    {
        $url = Arr::get($delivery->notification->data ?? [], 'action_url')
            ?: Arr::get($delivery->notification->data ?? [], 'route');

        return $url ? url($url) : null;
    }

    private function textMessage(NotificationDelivery $delivery): string
    {
        $customMessage = $this->payloadValue($delivery, 'sms_message');

        if (is_string($customMessage) && trim($customMessage) !== '') {
            return trim($customMessage);
        }

        return trim(implode("\n", array_filter([
            $delivery->notification->title,
            $delivery->notification->message,
        ])));
    }

    private function markSent(NotificationDelivery $delivery, ?string $providerMessageId = null): void
    {
        $delivery->update([
            'status' => NotificationDelivery::STATUS_SENT,
            'sent_at' => now(),
            'failed_at' => null,
            'error_message' => null,
            'provider_message_id' => $providerMessageId,
        ]);
        event(new NotificationDeliveryStatusChanged($delivery->id, NotificationDelivery::STATUS_SENT));
    }

    private function fail(NotificationDelivery $delivery, string $message, bool $final = true): void
    {
        $delivery->update([
            'status' => NotificationDelivery::STATUS_FAILED,
            'failed_at' => now(),
            'error_message' => mb_substr($message, 0, 1000),
        ]);

        if ($final) {
            event(new NotificationDeliveryStatusChanged($delivery->id, NotificationDelivery::STATUS_FAILED));
        }
    }

    private function handleProviderFailure(NotificationDelivery $delivery, int $status, string $message): void
    {
        if ($status === 408 || $status === 429 || $status >= 500) {
            $this->fail($delivery, $message, false);
            throw new RetryableDeliveryException("Provider returned HTTP {$status}: ".mb_substr($message, 0, 800));
        }

        $this->fail($delivery, $message);
    }

    private function skip(NotificationDelivery $delivery, string $message): void
    {
        $delivery->update([
            'status' => NotificationDelivery::STATUS_SKIPPED,
            'failed_at' => now(),
            'error_message' => $message,
        ]);
        event(new NotificationDeliveryStatusChanged($delivery->id, NotificationDelivery::STATUS_SKIPPED));
    }
}
