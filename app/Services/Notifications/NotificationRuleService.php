<?php

namespace App\Services\Notifications;

use App\Contracts\Inbox\WorkspaceContext;
use App\Models\NotificationTemplate;
use App\Models\NotificationTemplateVariant;
use App\Services\CommunicationProviderTemplateService;
use App\Services\Modules\ModuleDiscoveryService;
use App\Services\NotificationSettingsService;
use App\Services\NotificationTemplateService;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

/**
 * Which channels each message goes out on (Settings > Notifications > Rules). A message supports the channels its
 * module registered a text for; the admin switches each one on or off and can edit the SMS / WhatsApp text.
 */
class NotificationRuleService
{
    public const CHANNELS = ['email', 'sms', 'whatsapp'];

    /** @var array<string, ?array> */
    private array $plans = [];

    public function __construct(
        private readonly WorkspaceContext $workspace,
        private readonly NotificationTemplateService $templates,
        private readonly NotificationSettingsService $settings,
        private readonly CommunicationProviderTemplateService $providerTemplates,
        private readonly ModuleDiscoveryService $modules,
    ) {}

    /**
     * What a message needs for sending: its switched-on channels, its texts and WhatsApp template.
     * Null when the message is not registered (module not installed yet), so callers keep their own default.
     *
     * @return array{channels: array<int, string>, texts: array<string, string>, whatsapp_template: ?string}|null
     */
    public function plan(string $key): ?array
    {
        if (array_key_exists($key, $this->plans)) {
            return $this->plans[$key];
        }

        $template = $this->query()->where('key', $key)->first();

        if (! $template) {
            return $this->plans[$key] = null;
        }

        // A plain collection: an Eloquent one's except() works on model ids, not on these channel keys.
        $variants = $template->variants->toBase()->keyBy('channel');

        return $this->plans[$key] = [
            'channels' => $variants->filter(fn (NotificationTemplateVariant $variant): bool => $variant->enabled)->keys()->values()->all(),
            'texts' => $variants->except('email')->map(fn (NotificationTemplateVariant $variant): string => (string) $variant->body)->all(),
            'whatsapp_template' => data_get($variants->get('whatsapp')?->settings, 'provider_template'),
        ];
    }

    /** The message's text for a channel with the values filled in; empty when it has no such text. */
    public function text(string $key, string $channel, array $variables): string
    {
        $text = (string) ($this->plan($key)['texts'][$channel] ?? '');

        return $text === '' ? '' : $this->templates->fillText($text, $variables);
    }

    /** Every message grouped by module, with each channel's state, for the admin page. */
    public function catalog(): array
    {
        $configured = collect(self::CHANNELS)->mapWithKeys(fn (string $channel): array => [
            $channel => $this->settings->isChannelConfigured($channel),
        ])->all();

        $modules = $this->query()
            ->where('key', '!=', 'core.notification')
            ->orderBy('module')
            ->orderBy('name')
            ->get()
            ->groupBy('module')
            ->map(fn ($templates, string $module): array => [
                'id' => $module,
                'label' => $this->moduleName($module),
                'messages' => $templates->map(fn (NotificationTemplate $template): array => $this->row($template))->values()->all(),
            ])
            ->values()
            ->all();

        return [
            'modules' => $modules,
            'channels' => collect(self::CHANNELS)->map(fn (string $channel): array => [
                'value' => $channel,
                'label' => match ($channel) {
                    'sms' => 'SMS',
                    'whatsapp' => 'WhatsApp',
                    default => 'Email',
                },
                'configured' => $configured[$channel],
            ])->all(),
            'whatsapp_templates' => $this->providerTemplates->approvedOptions('whatsapp')
                ->map(fn ($template): array => ['name' => $template->name, 'language' => $template->language])
                ->unique('name')
                ->values()
                ->all(),
        ];
    }

    public function setEnabled(NotificationTemplate $template, string $channel, bool $enabled): array
    {
        $variant = $this->variant($template, $channel);

        if ($enabled && $channel === 'whatsapp' && blank(data_get($variant->settings, 'provider_template'))) {
            throw ValidationException::withMessages([
                'enabled' => 'Choose the approved WhatsApp template for this message first.',
            ]);
        }

        $variant->update(['enabled' => $enabled]);

        return $this->row($template->refresh());
    }

    /** Saves the SMS / WhatsApp text; an empty text puts the module's default back. */
    public function updateText(NotificationTemplate $template, string $channel, ?string $body, ?string $providerTemplate = null): array
    {
        abort_if($channel === 'email', 422, 'Edit email content in Email Templates.');
        $variant = $this->variant($template, $channel);

        DB::transaction(function () use ($variant, $channel, $body, $providerTemplate): void {
            $variant->body = filled($body) ? trim(strip_tags((string) $body)) : $variant->default_body;

            if ($channel === 'whatsapp') {
                $variant->settings = [...(array) $variant->settings, 'provider_template' => $providerTemplate ?: null];
                // Without a template the message cannot go out on WhatsApp.
                $variant->enabled = $variant->enabled && filled($providerTemplate);
            }

            $variant->save();
        });

        return $this->row($template->refresh());
    }

    private function row(NotificationTemplate $template): array
    {
        $template->loadMissing(['variants' => fn ($query) => $query->where('is_active', true)]);
        $variants = $template->variants->keyBy('channel');

        return [
            'id' => $template->id,
            'key' => $template->key,
            'name' => $template->name,
            'description' => $template->description,
            'trigger' => data_get($template->meta, 'trigger'),
            'audience' => data_get($template->meta, 'audience', 'customer'),
            'sent_by' => data_get($template->meta, 'sent_by', 'automatic'),
            'variables' => array_values((array) $template->variables),
            'channels' => collect(self::CHANNELS)->mapWithKeys(fn (string $channel): array => [
                $channel => ($variant = $variants->get($channel)) ? [
                    'enabled' => (bool) $variant->enabled,
                    'body' => $channel === 'email' ? null : (string) $variant->body,
                    'default_body' => $channel === 'email' ? null : (string) $variant->default_body,
                    'provider_template' => data_get($variant->settings, 'provider_template'),
                    'recommended' => in_array($channel, (array) data_get($template->meta, 'recommended', []), true),
                ] : null,
            ])->all(),
        ];
    }

    private function moduleName(string $module): string
    {
        $name = rescue(fn () => $this->modules->manifest($module)['name'] ?? null, null, false);

        return is_string($name) && $name !== '' ? $name : Str::headline($module);
    }

    private function variant(NotificationTemplate $template, string $channel): NotificationTemplateVariant
    {
        abort_unless($template->workspace_key === $this->workspace->key(), 404);

        return $template->variants()->where('channel', $channel)->where('is_active', true)->first()
            ?? throw ValidationException::withMessages(['channel' => 'This message cannot be sent on that channel.']);
    }

    private function query()
    {
        return NotificationTemplate::query()
            ->with(['variants' => fn ($query) => $query->where('is_active', true)])
            ->where('workspace_key', $this->workspace->key())
            ->where('is_active', true);
    }
}
