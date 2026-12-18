<?php

namespace App\Services\Notifications;

use App\Services\NotificationService;
use Illuminate\Database\Eloquent\Model;

/**
 * Sends one registered message (a notification template) to a person on every channel the admin switched on
 * for it in Settings > Notifications > Rules, where that person can be reached.
 */
class TemplateMessageSender
{
    public function __construct(
        private readonly NotificationService $notifications,
        private readonly NotificationRuleService $rules,
    ) {}

    /**
     * @param  array{email?: ?string, phone?: ?string}  $to
     * @param  array<string, mixed>  $variables  the template's values, shared by email and text messages
     * @param  array{email_subject?: string, attachments?: array, idempotency_key?: ?string, created_by?: ?int, default_channels?: array<int, string>, data?: array}  $options  `data` is extra notification data (an action_url, say)
     * @return array<int, string> the channels it was handed over on
     */
    public function send(string $key, Model $notifiable, array $to, string $title, array $variables, array $options = []): array
    {
        $plan = $this->rules->plan($key);
        $email = trim((string) ($to['email'] ?? ''));
        $phone = trim((string) ($to['phone'] ?? ''));
        // A message the module has not registered yet keeps sending as it did before the rules existed.
        $channels = $plan['channels'] ?? ($options['default_channels'] ?? ['email']);
        // A text can't carry the invoice or attachment file, so it says where they went, but only when an email goes too.
        $textVariables = [
            ...$variables,
            'email_note' => in_array('email', $channels, true) && $email !== '' ? 'Full details are in your email.' : '',
        ];
        $texts = [
            'sms' => $this->rules->text($key, 'sms', $textVariables),
            'whatsapp' => $this->rules->text($key, 'whatsapp', $textVariables),
        ];

        $channels = array_values(array_filter($channels, fn (string $channel): bool => match ($channel) {
            'email' => $email !== '',
            'sms' => $phone !== '' && $texts['sms'] !== '',
            'whatsapp' => $phone !== '' && $texts['whatsapp'] !== '' && filled($plan['whatsapp_template'] ?? null),
            default => false,
        }));

        if ($channels === []) {
            return [];
        }

        $this->notifications->send(
            type: $key,
            title: $title,
            message: null,
            recipientIds: null,
            notifiable: $notifiable,
            data: array_filter([
                ...($options['data'] ?? []),
                'email_to' => $email ?: null,
                'email_subject' => $options['email_subject'] ?? null,
                'email_template_key' => $key,
                'email_template_data' => $variables,
                'email_attachments' => $options['attachments'] ?? [],
                'sms_to' => $phone ?: null,
                'sms_message' => $texts['sms'] ?: null,
                'whatsapp_to' => $phone ?: null,
                'whatsapp_template' => in_array('whatsapp', $channels, true) ? $plan['whatsapp_template'] : null,
                'whatsapp_template_parameters' => in_array('whatsapp', $channels, true) ? [$texts['whatsapp']] : null,
            ], fn (mixed $value): bool => $value !== null && $value !== []),
            createdBy: $options['created_by'] ?? null,
            channels: $channels,
            idempotencyKey: $options['idempotency_key'] ?? null,
        );

        return $channels;
    }
}
