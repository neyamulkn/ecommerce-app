<?php

namespace App\Services;

use Illuminate\Support\Arr;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

class NotificationSettingsService
{
    public const CHANNELS = ['database', 'email', 'sms', 'whatsapp'];

    private ?array $runtimeSettings = null;

    public function defaults(): array
    {
        return [
            'event_rules' => $this->defaultEventRules(),
        ];
    }

    public function all(bool $runtime = false): array
    {
        if ($runtime && $this->runtimeSettings !== null) {
            return $this->runtimeSettings;
        }

        $settings = site_settings('notification_settings', [], null, true);
        $settings = array_replace_recursive($this->defaults(), is_array($settings) ? $settings : []);
        unset($settings['email'], $settings['sms'], $settings['whatsapp']);
        unset($settings['defaults']);
        $settings['realtime'] = app(RealtimeSettingsService::class)->all($runtime);

        if (! $runtime) {
            $settings['channels'] = $this->configuredChannelOptions();
            $settings['event_modules'] = $this->eventModules();
        }

        return $runtime ? $this->runtimeSettings = $settings : $settings;
    }

    public function update(array $input): array
    {
        $current = site_settings('notification_settings', [], null, true);
        $settings = array_replace_recursive($this->defaults(), is_array($current) ? $current : []);
        $input = array_replace_recursive($settings, $input);

        unset($input['email'], $input['sms'], $input['whatsapp']);
        unset($input['defaults']);
        unset($input['channels'], $input['event_modules']);

        $input['event_rules'] = $this->validatedEventRules(
            data_get($input, 'event_rules', []),
            data_get($settings, 'event_rules', []),
        );

        foreach (['realtime.enabled', 'realtime.use_env_config'] as $path) {
            data_set($input, $path, (bool) data_get($input, $path));
        }

        unset($input['realtime']);

        SiteSettingService::updateOrCreate('notification_settings', $input);
        $this->runtimeSettings = null;

        return $this->all();
    }

    public function updateEventRule(
        string $module,
        string $group,
        string $event,
        string $channel,
        bool $enabled,
    ): array {
        $path = "{$module}.{$group}.{$event}.{$channel}";
        $defaults = $this->defaultEventRules();

        if (! Arr::has($defaults, $path)) {
            throw ValidationException::withMessages([
                'event' => 'The selected notification event is invalid.',
            ]);
        }

        $rules = data_get($this->all(true), 'event_rules', []);
        data_set($rules, $path, $enabled);

        return $this->update(['event_rules' => $rules]);
    }

    public function availableChannels(): array
    {
        return collect(self::CHANNELS)
            ->filter(fn (string $channel): bool => $this->isChannelConfigured($channel))
            ->values()
            ->all();
    }

    public function isChannelConfigured(string $channel): bool
    {
        if (in_array($channel, ['email', 'sms', 'whatsapp'], true)) {
            return app(CommunicationAccountService::class)->hasReady($channel);
        }

        return match ($channel) {
            'database' => true,
            default => false,
        };
    }

    public function configuredChannelOptions(): array
    {
        $labels = [
            'database' => 'Database',
            'email' => 'Email',
            'sms' => 'SMS',
            'whatsapp' => 'WhatsApp',
        ];

        return collect(self::CHANNELS)
            ->map(function (string $channel) use ($labels): array {
                $accounts = app(CommunicationAccountService::class);

                return [
                    'value' => $channel,
                    'label' => $labels[$channel],
                    'configured' => $this->isChannelConfigured($channel),
                    'fallback_configured' => $channel === 'email' && $accounts->hasDefaultMailConfig(),
                ];
            })
            ->values()
            ->all();
    }

    public function normalizeChannels(mixed $channels): array
    {
        if (is_string($channels)) {
            $channels = [$channels];
        }

        return collect(is_array($channels) ? $channels : [])
            ->map(fn (mixed $channel): string => strtolower(trim((string) $channel)))
            ->filter(fn (string $channel): bool => in_array($channel, self::CHANNELS, true))
            ->unique()
            ->values()
            ->all();
    }

    public function notificationChannels(array|string|null $channels = null, ?string $legacyChannel = null): array
    {
        $explicitChannels = $channels !== null ? $this->normalizeChannels($channels) : [];
        $legacyChannels = $this->normalizeChannels($legacyChannel ?: []);
        $legacyChannelIsExplicit = $channels === null
            && $legacyChannels !== []
            && $legacyChannels !== ['database'];

        if ($explicitChannels !== []) {
            $resolved = $explicitChannels;
        } elseif ($legacyChannelIsExplicit) {
            $resolved = $legacyChannels;
        } else {
            $resolved = ['database'];
        }

        $configured = collect($resolved)
            ->map(fn (string $channel): string => strtolower(trim($channel)))
            ->filter(fn (string $channel): bool => in_array($channel, self::CHANNELS, true))
            ->unique()
            ->filter(fn (string $channel): bool => $this->isChannelConfigured($channel))
            ->values()
            ->all();

        return $configured;
    }

    /**
     * Resolve an event's enabled external channels while keeping signed-in
     * recipients on the in-app bell channel.
     */
    public function channelsForEvent(string $module, string $group, string $event): array
    {
        $channels = ['database'];
        $rule = data_get($this->all(true), "event_rules.{$module}.{$group}.{$event}", []);

        foreach (self::EXTERNAL_EVENT_CHANNELS as $channel) {
            if ((bool) data_get($rule, $channel, false)) {
                $channels[] = $channel;
            }
        }

        return $channels;
    }

    public function shouldQueueExternalDelivery(int $_recipientCount): bool
    {
        return true;
    }

    private const EXTERNAL_EVENT_CHANNELS = ['email', 'sms'];

    private function eventModules(): array
    {
        return collect(config('notification_events.modules', []))
            ->map(function (mixed $definition, string $module): array {
                $definition = is_array($definition) ? $definition : [];

                return [
                    'id' => $module,
                    'label' => (string) ($definition['label'] ?? Str::headline($module)),
                    'description' => (string) ($definition['description'] ?? ''),
                    'groups' => array_values(array_filter(
                        $definition['groups'] ?? [],
                        fn (mixed $group): bool => is_array($group) && filled($group['id'] ?? null),
                    )),
                ];
            })
            ->values()
            ->all();
    }

    private function defaultEventRules(): array
    {
        $rules = [];

        foreach ($this->eventModules() as $module) {
            foreach ($module['groups'] as $group) {
                foreach ($group['sections'] ?? [] as $section) {
                    foreach ($section['events'] ?? [] as $event) {
                        $eventId = (string) ($event['id'] ?? '');
                        if ($eventId === '') {
                            continue;
                        }

                        foreach (self::EXTERNAL_EVENT_CHANNELS as $channel) {
                            data_set(
                                $rules,
                                "{$module['id']}.{$group['id']}.{$eventId}.{$channel}",
                                (bool) data_get($event, "channels.{$channel}", false),
                            );
                        }
                    }
                }
            }
        }

        return $rules;
    }

    private function validatedEventRules(mixed $submitted, mixed $current): array
    {
        $rules = is_array($current) ? $current : [];
        $submitted = is_array($submitted) ? $submitted : [];

        foreach ($this->defaultEventRules() as $module => $groups) {
            foreach ($groups as $group => $events) {
                foreach ($events as $event => $defaults) {
                    foreach (self::EXTERNAL_EVENT_CHANNELS as $channel) {
                        data_set(
                            $rules,
                            "{$module}.{$group}.{$event}.{$channel}",
                            (bool) data_get($submitted, "{$module}.{$group}.{$event}.{$channel}", $defaults[$channel]),
                        );
                    }
                }
            }
        }

        return $rules;
    }
}
