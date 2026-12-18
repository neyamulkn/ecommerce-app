<?php

namespace App\Services\Inbox;

use App\Services\SiteSettingService;

class InboxAppearanceSettingsService
{
    private const KEY = 'inbox_appearance_settings';

    public function get(): array
    {
        $stored = site_settings(self::KEY, [], null, true);

        return array_replace_recursive($this->defaults(), is_array($stored) ? $stored : []);
    }

    public function update(array $settings): array
    {
        $value = array_replace_recursive($this->defaults(), $settings);
        SiteSettingService::updateOrCreate(self::KEY, $value);

        return $value;
    }

    public function defaults(): array
    {
        return [
            'colors' => [
                'accent' => '#2563eb',
                'panel' => '#ffffff',
                'border' => '#e2e8f0',
                'incoming_background' => '#ffffff',
                'incoming_text' => '#0f172a',
                'outgoing_background' => '#2563eb',
                'outgoing_text' => '#ffffff',
                'internal_background' => '#fffbeb',
                'internal_text' => '#78350f',
            ],
            'density' => 'comfortable',
            'bubble_radius' => 'large',
            'display' => [
                'avatar' => true,
                'author' => true,
                'timestamp' => true,
                'attachments' => true,
                'attachment_previews' => true,
                'day_dividers' => true,
                'delivery_status' => true,
                'edited' => true,
                'internal_label' => true,
                'message_actions' => true,
            ],
        ];
    }
}
