<?php

namespace App\Services;

class SocialSettingsService
{
    public const PLATFORMS = [
        'website',
        'facebook',
        'instagram',
        'youtube',
        'linkedin',
        'whatsapp',
        'telegram',
        'tripadvisor',
        'x',
        'tiktok',
        'pinterest',
        'location',
        'google_business',
        'trustpilot',
        'threads',
        'snapchat',
        'other',
    ];

    public function all(): array
    {
        $saved = site_settings('social_settings', [], null, true);
        $saved = is_array($saved) ? $saved : [];
        $links = array_key_exists('social_links', $saved)
            ? $this->normalizeLinks($saved['social_links'])
            : $this->linksFromProfiles($saved['social_profiles'] ?? []);

        return [
            'social_links' => $links,
            'social_profiles' => $this->profilesFromLinks($links),
        ];
    }

    public function update(array $input): array
    {
        $saved = site_settings('social_settings', [], null, true);
        $saved = is_array($saved) ? $saved : [];

        if (array_key_exists('social_links', $input)) {
            $links = $this->normalizeLinks($input['social_links']);
        } elseif (array_key_exists('social_profiles', $input)) {
            $links = $this->linksFromProfiles($input['social_profiles']);
        } elseif (array_key_exists('social_links', $saved)) {
            $links = $this->normalizeLinks($saved['social_links']);
        } else {
            $links = $this->linksFromProfiles($saved['social_profiles'] ?? []);
        }

        $storedSettings = [
            'social_links' => $links,
        ];

        SiteSettingService::updateOrCreate('social_settings', $storedSettings);

        return $storedSettings;
    }

    private function normalizeLinks(mixed $links): array
    {
        if (! is_array($links)) {
            return [];
        }

        $normalized = [];
        $seenPlatforms = [];

        foreach ($links as $link) {
            if (! is_array($link)) {
                continue;
            }

            $platform = strtolower(trim((string) ($link['platform'] ?? '')));
            $url = trim((string) ($link['url'] ?? ''));
            $visualType = strtolower(trim((string) ($link['visual_type'] ?? 'icon')));
            $image = trim((string) ($link['image'] ?? ''));
            $label = trim((string) ($link['label'] ?? ''));

            if (
                $url === '' ||
                ! in_array($platform, self::PLATFORMS, true) ||
                ($platform !== 'other' && isset($seenPlatforms[$platform]))
            ) {
                continue;
            }

            if (! in_array($visualType, ['icon', 'image', 'none'], true)) {
                $visualType = 'icon';
            }

            $normalized[] = [
                'platform' => $platform,
                'url' => $url,
                'visual_type' => $visualType,
                'image' => $image,
                'label' => $platform === 'other' ? $label : '',
            ];

            if ($platform !== 'other') {
                $seenPlatforms[$platform] = true;
            }
        }

        return $normalized;
    }

    private function linksFromProfiles(mixed $profiles): array
    {
        if (! is_array($profiles)) {
            return [];
        }

        $links = [];

        foreach (self::PLATFORMS as $platform) {
            $url = trim((string) ($profiles[$platform] ?? ''));

            if ($url !== '') {
                $links[] = [
                    'platform' => $platform,
                    'url' => $url,
                    'visual_type' => 'icon',
                    'image' => '',
                    'label' => '',
                ];
            }
        }

        return $links;
    }

    private function profilesFromLinks(array $links): array
    {
        $profiles = array_fill_keys(self::PLATFORMS, '');

        foreach ($links as $link) {
            $profiles[$link['platform']] = $link['url'];
        }

        return $profiles;
    }
}
