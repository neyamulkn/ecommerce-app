<?php

namespace App\Support;

class BusinessHours
{
    public const DAYS = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'];

    public static function defaults(): array
    {
        return [
            'business_hours_enabled' => false,
            'business_hours' => array_combine(self::DAYS, array_map(fn (string $day): array => [
                'closed' => in_array($day, ['friday', 'saturday'], true),
                'open' => '',
                'close' => '',
            ], self::DAYS)),
            'business_hours_exceptions' => [],
        ];
    }
}
