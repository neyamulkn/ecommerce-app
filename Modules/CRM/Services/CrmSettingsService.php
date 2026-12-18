<?php

namespace Modules\CRM\Services;

use App\Models\InstalledPackage;
use App\Services\NotificationSettingsService;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;
use Modules\CRM\Models\CrmPipelineStage;

class CrmSettingsService
{
    private const FOLLOW_UP_CHANNELS = ['email', 'sms'];

    private ?array $settings = null;

    public function __construct(
        private readonly NotificationSettingsService $notificationSettings,
    ) {}

    public function all(): array
    {
        if ($this->settings !== null) {
            return $this->settings;
        }

        $module = InstalledPackage::query()
            ->where('slug', 'crm')
            ->where('status', '!=', InstalledPackage::STATUS_UNINSTALLED)
            ->first(['settings']);

        return $this->settings = $this->normalize(is_array($module?->settings) ? $module->settings : []);
    }

    public function defaults(): array
    {
        $path = base_path('Modules/CRM/Config/settings.php');

        return is_file($path) ? require $path : [];
    }

    public function reorderPipelineStages(array $stageIds): void
    {
        DB::transaction(function () use ($stageIds): void {
            $stages = CrmPipelineStage::query()
                ->where('entity_type', 'lead')
                ->where('is_won', false)
                ->where('is_lost', false)
                ->whereNotIn('key', ['converted', 'won', 'lost'])
                ->orderBy('id')
                ->lockForUpdate()
                ->get();
            $stageIds = array_map('intval', $stageIds);

            if (count($stageIds) !== $stages->count() || array_diff($stageIds, $stages->modelKeys())) {
                throw ValidationException::withMessages([
                    'stage_ids' => 'Pipeline stages have changed. Reload the page and try again.',
                ]);
            }

            $stages = $stages->keyBy('id');

            foreach ($stageIds as $index => $stageId) {
                $stages[$stageId]->update(['sort_order' => $index + 1]);
            }
        });
    }

    public function normalize(array $settings): array
    {
        $normalized = [];

        foreach ($this->defaults() as $section => $defaults) {
            $values = is_array($settings[$section] ?? null) ? $settings[$section] : [];
            $normalized[$section] = array_replace(
                $defaults,
                array_intersect_key($values, $defaults)
            );
        }

        $days = $normalized['follow_up']['upcoming_days'];
        $normalized['follow_up']['upcoming_days'] = filled($days) ? (int) $days : null;

        return $normalized;
    }

    public function value(string $key, mixed $default = null): mixed
    {
        $settings = $this->all();

        foreach (explode('.', $key) as $segment) {
            if (! is_array($settings) || ! array_key_exists($segment, $settings)) {
                return $default;
            }

            $settings = $settings[$segment];
        }

        return $settings;
    }

    public function autoAssignmentEnabled(): bool
    {
        return (bool) $this->value('automation.auto_assignment_enabled', false);
    }

    public function eligibleStaffIds(): array
    {
        return collect($this->value('automation.eligible_staff_ids', []))
            ->map(fn (mixed $staffId): int => (int) $staffId)
            ->filter()
            ->unique()
            ->values()
            ->all();
    }

    public function firstResponseAlertMinutes(): int
    {
        return max(0, (int) $this->value('automation.first_response_alert_minutes', 60));
    }

    public function salesStageKey(string $documentStatus): ?string
    {
        $stageKey = $this->value("sales_automation.{$documentStatus}_stage");

        return filled($stageKey) ? (string) $stageKey : null;
    }

    public function salesRecoveryFollowUpHours(): int
    {
        return max(0, (int) $this->value('sales_automation.recovery_follow_up_hours', 24));
    }

    public function salesWonTrigger(): string
    {
        return (string) $this->value('sales_automation.won_trigger', 'payment');
    }

    public function followUpRemindersEnabled(): bool
    {
        return (bool) $this->value('notifications.follow_up_reminders_enabled', true);
    }

    public function upcomingFollowUpDays(): ?int
    {
        return $this->value('follow_up.upcoming_days');
    }

    public function scopeUpcomingFollowUps(Builder $query): Builder
    {
        $start = now(business_timezone())->addDay()->startOfDay();
        $query->where('follow_up_at', '>=', $start->copy()->utc());
        $days = $this->upcomingFollowUpDays();

        if ($days !== null) {
            $query->where('follow_up_at', '<', $start->copy()->addDays($days)->utc());
        }

        return $query;
    }

    public function followUpReminderOffsetMinutes(): int
    {
        $offset = (int) $this->value('notifications.follow_up_reminder_offset_minutes', 60);

        return max(1, min($offset, 10080));
    }

    public function followUpReminderChannels(): array
    {
        return $this->normalizeFollowUpReminderChannels(
            $this->value('notifications.follow_up_reminder_channels', [])
        );
    }

    public function availableFollowUpReminderChannelOptions(): array
    {
        return collect($this->notificationSettings->configuredChannelOptions())
            ->filter(fn (array $option): bool => in_array($option['value'], self::FOLLOW_UP_CHANNELS, true))
            ->filter(fn (array $option): bool => (bool) $option['configured'])
            ->map(fn (array $option): array => [
                'value' => $option['value'],
                'label' => $option['label'],
            ])
            ->values()
            ->all();
    }

    public function availableFollowUpReminderChannels(): array
    {
        return array_column($this->availableFollowUpReminderChannelOptions(), 'value');
    }

    public function normalizeFollowUpReminderChannels(mixed $channels): array
    {
        if (is_string($channels)) {
            $channels = [$channels];
        }

        return collect(is_array($channels) ? $channels : [])
            ->map(fn (mixed $channel): string => strtolower(trim((string) $channel)))
            ->filter(fn (string $channel): bool => in_array($channel, self::FOLLOW_UP_CHANNELS, true))
            ->unique()
            ->values()
            ->all();
    }
}
