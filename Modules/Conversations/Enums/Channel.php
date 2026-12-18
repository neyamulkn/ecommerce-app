<?php

namespace Modules\Conversations\Enums;

enum Channel: string
{
    case WhatsApp = 'whatsapp';
    case Messenger = 'messenger';
    case Instagram = 'instagram';

    public function label(): string
    {
        return match ($this) {
            self::WhatsApp => 'WhatsApp',
            self::Messenger => 'Facebook Messenger',
            self::Instagram => 'Instagram',
        };
    }

    /**
     * Meta webhook `object` value that carries events for this channel.
     */
    public function webhookObject(): string
    {
        return match ($this) {
            self::WhatsApp => 'whatsapp_business_account',
            self::Messenger => 'page',
            self::Instagram => 'instagram',
        };
    }

    /**
     * Only WhatsApp requires pre-approved templates to re-open a closed
     * messaging window; Messenger and Instagram use message tags instead.
     */
    public function supportsTemplates(): bool
    {
        return $this === self::WhatsApp;
    }

    /**
     * How long freeform replies stay allowed after the last customer message.
     */
    public function freeformWindowHours(): int
    {
        return 24;
    }

    /**
     * Messenger and Instagram let a human agent answer for seven days past the
     * standard window when the message carries the HUMAN_AGENT tag. WhatsApp
     * has no equivalent — it needs an approved template instead.
     */
    public function humanAgentWindowHours(): ?int
    {
        return match ($this) {
            self::WhatsApp => null,
            self::Messenger, self::Instagram => 168,
        };
    }

    /**
     * WhatsApp puts the customer's profile name in the webhook itself; the
     * other two only give an opaque id that must be resolved over the API.
     */
    public function supportsProfileLookup(): bool
    {
        return $this !== self::WhatsApp;
    }

    /**
     * Whether the channel accepts read receipts / typing indicators from us.
     */
    public function supportsSenderActions(): bool
    {
        return true;
    }

    /**
     * Whether the business can configure what a first-time visitor sees
     * (greeting, ice breakers, persistent menu) before they type.
     */
    public function supportsEntryPoints(): bool
    {
        return $this !== self::WhatsApp;
    }

    /**
     * Whether a public comment on a post can be turned into a conversation.
     */
    public function supportsCommentCapture(): bool
    {
        return $this === self::Instagram;
    }

    /**
     * Label for the channel-scoped account identifier shown in settings.
     */
    public function externalIdLabel(): string
    {
        return match ($this) {
            self::WhatsApp => 'Phone Number ID',
            self::Messenger => 'Facebook Page ID',
            self::Instagram => 'Instagram Professional Account ID',
        };
    }

    /**
     * Meta webhook fields the account must be subscribed to for the Inbox to
     * receive anything. Shown in the setup guide.
     *
     * @return string[]
     */
    public function webhookFields(): array
    {
        return match ($this) {
            self::WhatsApp => ['messages'],
            self::Messenger => ['messages', 'messaging_postbacks', 'message_deliveries', 'message_reads', 'message_reactions'],
            self::Instagram => ['messages', 'messaging_postbacks', 'message_reactions', 'comments'],
        };
    }

    public static function tryFromValue(?string $value): ?self
    {
        return $value === null ? null : self::tryFrom($value);
    }

    /**
     * @return string[]
     */
    public static function values(): array
    {
        return array_map(fn (self $case): string => $case->value, self::cases());
    }

    /**
     * @return array<int, array<string, mixed>>
     */
    public static function options(): array
    {
        return array_map(fn (self $case): array => [
            'value' => $case->value,
            'label' => $case->label(),
            'supports_templates' => $case->supportsTemplates(),
            'external_id_label' => $case->externalIdLabel(),
            'freeform_window_hours' => $case->freeformWindowHours(),
            'human_agent_window_hours' => $case->humanAgentWindowHours(),
            'webhook_fields' => $case->webhookFields(),
            'supports_entry_points' => $case->supportsEntryPoints(),
            'supports_comment_capture' => $case->supportsCommentCapture(),
        ], self::cases());
    }
}
