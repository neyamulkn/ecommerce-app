<?php

namespace App\Services;

use App\Contracts\Inbox\WorkspaceContext;
use App\Models\NotificationTemplate;
use App\Models\NotificationTemplateVariant;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use InvalidArgumentException;

class NotificationTemplateRegistryService
{
    public function __construct(private readonly WorkspaceContext $workspace) {}

    /**
     * Register a module's templates without overwriting administrator edits.
     *
     * @param  array<int, array<string, mixed>>  $definitions
     */
    public function syncModule(string $module, array $definitions, bool $active = true): void
    {
        $module = Str::slug($module);

        DB::transaction(function () use ($module, $definitions, $active): void {
            $registeredKeys = [];

            foreach ($definitions as $definition) {
                $key = trim((string) ($definition['key'] ?? ''));

                if ($key === '' || empty($definition['name'])) {
                    throw new InvalidArgumentException('Notification template definitions require key and name.');
                }

                $registeredKeys[] = $key;
                $template = NotificationTemplate::query()->updateOrCreate(
                    ['workspace_key' => $this->workspace->key(), 'key' => $key],
                    [
                        'module' => $module,
                        'name' => (string) $definition['name'],
                        'description' => $definition['description'] ?? null,
                        'variables' => array_values((array) ($definition['variables'] ?? [])),
                        'meta' => [
                            // Who gets it: customer or staff.
                            'audience' => in_array($definition['audience'] ?? null, ['customer', 'staff'], true) ? $definition['audience'] : 'customer',
                            // automatic, or staff pick the channels each time they send it (a voucher, say).
                            'sent_by' => ($definition['sent_by'] ?? null) === 'staff' ? 'staff' : 'automatic',
                            // When it goes out, shown in the rules list.
                            'trigger' => isset($definition['trigger']) ? (string) $definition['trigger'] : null,
                            // Channels worth switching on for this message, marked "Recommended" in the rules.
                            'recommended' => array_values(array_intersect(
                                (array) ($definition['recommended'] ?? []),
                                array_map('strval', array_keys((array) ($definition['variants'] ?? []))),
                            )),
                        ],
                        'is_active' => $active,
                    ]
                );

                $channels = [];
                foreach ((array) ($definition['variants'] ?? []) as $channel => $variantDefinition) {
                    $channels[] = $this->syncVariant($template, (string) $channel, (array) $variantDefinition, $active);
                }

                // A channel the module no longer offers for this message goes, so it cannot come back on.
                if ($channels !== []) {
                    $template->variants()->whereNotIn('channel', $channels)->delete();
                }
            }

            NotificationTemplate::query()
                ->where('workspace_key', $this->workspace->key())
                ->where('module', $module)
                ->when($registeredKeys !== [], fn ($query) => $query->whereNotIn('key', $registeredKeys))
                ->update(['is_active' => false]);
        });
    }

    public function setModuleActive(string $module, bool $active): void
    {
        $templates = NotificationTemplate::query()
            ->where('workspace_key', $this->workspace->key())
            ->where('module', Str::slug($module))
            ->get(['id', 'workspace_key', 'key']);

        if ($templates->isEmpty()) {
            return;
        }

        DB::transaction(function () use ($templates, $active): void {
            NotificationTemplate::query()->whereKey($templates->modelKeys())->update(['is_active' => $active]);
            NotificationTemplateVariant::query()
                ->whereIn('notification_template_id', $templates->modelKeys())
                ->update(['is_active' => $active]);
        });

        foreach ($templates as $template) {
            cache()->forget('notification-template:'.sha1($template->workspace_key.'|'.$template->key));
        }
    }

    private function syncVariant(
        NotificationTemplate $template,
        string $channel,
        array $definition,
        bool $active,
    ): string {
        $channel = Str::lower(trim($channel));
        $body = (string) ($definition['body'] ?? '');

        if ($channel === '' || $body === '') {
            throw new InvalidArgumentException('Notification template variants require channel and body.');
        }

        $variant = $template->variants()->firstOrNew(['channel' => $channel]);
        $previousDefaultSubject = $variant->default_subject;
        $previousDefaultBody = $variant->default_body;
        $defaultSubject = $definition['subject'] ?? null;

        $variant->fill([
            'workspace_key' => $template->workspace_key,
            'default_subject' => $defaultSubject,
            'default_body' => $body,
            // Keep what the admin chose in the rules (a WhatsApp template); the module's own settings fill the rest.
            'settings' => [...(array) ($definition['settings'] ?? []), ...(array) ($variant->settings ?? [])],
            'is_active' => $active,
        ]);

        // The module's default applies only when the channel first appears; after that the switch is the admin's.
        if (! $variant->exists) {
            $variant->enabled = (bool) ($definition['enabled'] ?? $channel === 'email');
        }

        if (! $variant->exists || $variant->subject === $previousDefaultSubject) {
            $variant->subject = $defaultSubject;
        }

        if (! $variant->exists || $variant->body === $previousDefaultBody) {
            $variant->body = $body;
        }

        $variant->save();

        return $channel;
    }
}
