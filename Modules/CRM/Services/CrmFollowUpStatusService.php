<?php

namespace Modules\CRM\Services;

use App\Models\SettingOption;
use App\Services\SettingOptionService;
use Illuminate\Support\Collection;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Query\Builder as QueryBuilder;

class CrmFollowUpStatusService
{
    public const BEHAVIOR_OPEN = 'open';

    public const BEHAVIOR_CONTACTED = 'contacted';

    public const BEHAVIOR_FINAL = 'final';

    public const CONTACT_OUTCOMES = [
        [
            'key' => 'no_answer',
            'name' => 'No Answer',
            'color' => '#f59e0b',
            'metadata' => [
                'follow_up_behavior' => self::BEHAVIOR_FINAL,
                'follow_up_result_type' => 'unsuccessful',
                'suggest_next_follow_up' => true,
            ],
        ],
        [
            'key' => 'busy',
            'name' => 'Busy',
            'color' => '#d97706',
            'metadata' => [
                'follow_up_behavior' => self::BEHAVIOR_FINAL,
                'follow_up_result_type' => 'unsuccessful',
                'suggest_next_follow_up' => true,
            ],
        ],
        [
            'key' => 'call_back_requested',
            'name' => 'Call Back Requested',
            'color' => '#7c3aed',
            'metadata' => [
                'follow_up_behavior' => self::BEHAVIOR_FINAL,
                'follow_up_result_type' => 'successful',
                'suggest_next_follow_up' => true,
            ],
        ],
    ];

    private ?Collection $options = null;

    public function __construct(private readonly SettingOptionService $settingOptions) {}

    public function behavior(?string $status): string
    {
        $behavior = data_get($this->option($status)?->metadata, 'follow_up_behavior');

        return in_array($behavior, [self::BEHAVIOR_OPEN, self::BEHAVIOR_CONTACTED, self::BEHAVIOR_FINAL], true)
            ? $behavior
            : self::BEHAVIOR_OPEN;
    }

    public function isFinal(?string $status): bool
    {
        return $this->behavior($status) === self::BEHAVIOR_FINAL;
    }

    public function recordsContact(?string $status): bool
    {
        $option = $this->option($status);
        $behavior = data_get($option?->metadata, 'follow_up_behavior');
        $resultType = data_get($option?->metadata, 'follow_up_result_type');

        return $behavior === self::BEHAVIOR_CONTACTED
            || ($behavior === self::BEHAVIOR_FINAL && $resultType === 'successful');
    }

    public function finalStatuses(): array
    {
        return $this->options()
            ->filter(fn (SettingOption $option): bool => data_get($option->metadata, 'follow_up_behavior') === self::BEHAVIOR_FINAL)
            ->pluck('key')
            ->map(fn (string $status): string => strtolower($status))
            ->values()
            ->all();
    }

    public function scopeOngoing(Builder|QueryBuilder $query): Builder|QueryBuilder
    {
        return $query->whereNotIn('status', $this->finalStatuses())
            ->whereNull('metadata->next_follow_up_id');
    }

    public function scopeCompleted(Builder|QueryBuilder $query): Builder|QueryBuilder
    {
        $successful = $this->options()
            ->filter(fn (SettingOption $option): bool => data_get($option->metadata, 'follow_up_behavior') === self::BEHAVIOR_FINAL
                && data_get($option->metadata, 'follow_up_result_type') === 'successful')
            ->pluck('key')->all();
        $contacted = $this->options()
            ->filter(fn (SettingOption $option): bool => data_get($option->metadata, 'follow_up_behavior') === self::BEHAVIOR_CONTACTED)
            ->pluck('key')->all();

        return $query->where(fn ($query) => $query->whereIn('status', $successful)
            ->orWhere(fn ($query) => $query->whereIn('status', $contacted)->whereNotNull('metadata->next_follow_up_id')));
    }

    private function option(?string $status): ?SettingOption
    {
        return $this->options()->get(strtolower(trim((string) $status)));
    }

    private function options(): Collection
    {
        return $this->options ??= $this->settingOptions
            ->group('crm', 'follow_up_statuses')
            ->keyBy(fn (SettingOption $option): string => strtolower((string) $option->key));
    }
}
