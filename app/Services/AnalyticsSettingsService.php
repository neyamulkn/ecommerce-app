<?php

namespace App\Services;

class AnalyticsSettingsService
{
    private const DEFAULTS = [
        'enabled' => false,
        'google_analytics_measurement_id' => '',
    ];

    public function all(): array
    {
        $saved = site_settings('analytics_settings', [], null, true);
        $settings = array_replace(self::DEFAULTS, is_array($saved) ? $saved : []);

        return [
            'enabled' => (bool) $settings['enabled'],
            'google_analytics_measurement_id' => strtoupper(trim(
                (string) $settings['google_analytics_measurement_id']
            )),
        ];
    }

    public function update(array $input): array
    {
        $settings = [
            'enabled' => (bool) ($input['enabled'] ?? false),
            'google_analytics_measurement_id' => strtoupper(trim(
                (string) ($input['google_analytics_measurement_id'] ?? '')
            )),
        ];

        SiteSettingService::updateOrCreate('analytics_settings', $settings);

        return $settings;
    }
}
