<?php

namespace Modules\Marketing\Services;

use App\Models\InstalledPackage;
use Illuminate\Support\Carbon;

class MarketingSettingsService
{
    public function all(): array
    {
        $saved = InstalledPackage::query()->where('slug', 'marketing')->value('settings');

        return $this->merge(is_array($saved) ? $saved : []);
    }

    public function defaults(): array
    {
        return require dirname(__DIR__).'/Config/settings.php';
    }

    public function merge(array $saved): array
    {
        $settings = array_replace_recursive($this->defaults(), $saved);

        if (is_array(data_get($saved, 'sending.operating_days'))) {
            data_set($settings, 'sending.operating_days', array_values(data_get($saved, 'sending.operating_days')));
        }

        return $settings;
    }

    public function dailyFrequencyLimit(): int
    {
        return max(1, (int) data_get($this->all(), 'sending.daily_frequency_limit', 2));
    }

    public function nextAllowedAt(Carbon $requested, ?array $campaignSchedule = null): Carbon
    {
        $settings = $this->all();
        $sending = (array) data_get($settings, 'sending', []);

        if ($campaignSchedule !== null) {
            $sending = array_replace($sending, $campaignSchedule);
        }

        $sendingHoursEnabled = (bool) data_get($sending, 'sending_hours_enabled', true);

        $timezone = business_timezone();
        $local = $requested->copy()->setTimezone($timezone);
        $startTime = (string) data_get($sending, 'sending_hours_start', '09:00');
        $endTime = (string) data_get($sending, 'sending_hours_end', '21:00');
        $start = $local->copy()->setTimeFromTimeString($startTime);
        $end = $local->copy()->setTimeFromTimeString($endTime);
        $operatingDays = collect(data_get($sending, 'operating_days', range(1, 7)))
            ->map(fn ($day): int => (int) $day)
            ->filter(fn (int $day): bool => $day >= 1 && $day <= 7)
            ->unique()
            ->values()
            ->all();

        if ($operatingDays === []) {
            $operatingDays = range(1, 7);
        }

        if (! $sendingHoursEnabled) {
            if (in_array($local->dayOfWeekIso, $operatingDays, true)) {
                return $requested;
            }

            return $this->nextOperatingDayStart($local, $operatingDays, '00:00')
                ->setTimezone($requested->timezone);
        }

        if ($start->equalTo($end)) {
            if (in_array($local->dayOfWeekIso, $operatingDays, true)) {
                return $requested;
            }

            return $this->nextOperatingDayStart($local, $operatingDays, $startTime)
                ->setTimezone($requested->timezone);
        }

        if ($start->lessThan($end)) {
            if (in_array($local->dayOfWeekIso, $operatingDays, true) && $local->lessThan($start)) {
                return $start->setTimezone($requested->timezone);
            }

            if (in_array($local->dayOfWeekIso, $operatingDays, true) && $local->lessThan($end)) {
                return $requested;
            }

            return $this->nextOperatingDayStart($local, $operatingDays, $startTime)
                ->setTimezone($requested->timezone);
        }

        $previousDayWasOperating = in_array(
            $local->copy()->subDay()->dayOfWeekIso,
            $operatingDays,
            true,
        );
        $todayIsOperating = in_array($local->dayOfWeekIso, $operatingDays, true);

        if (($previousDayWasOperating && $local->lessThan($end)) || ($todayIsOperating && $local->greaterThanOrEqualTo($start))) {
            return $requested;
        }

        if ($todayIsOperating && $local->lessThan($start)) {
            return $start->setTimezone($requested->timezone);
        }

        return $this->nextOperatingDayStart($local, $operatingDays, $startTime)
            ->setTimezone($requested->timezone);
    }

    private function nextOperatingDayStart(Carbon $local, array $operatingDays, string $startTime): Carbon
    {
        for ($offset = 1; $offset <= 7; $offset++) {
            $candidate = $local->copy()->addDays($offset)->startOfDay();

            if (in_array($candidate->dayOfWeekIso, $operatingDays, true)) {
                return $candidate->setTimeFromTimeString($startTime);
            }
        }

        return $local;
    }
}
