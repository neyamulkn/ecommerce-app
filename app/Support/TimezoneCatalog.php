<?php

namespace App\Support;

use DateTimeZone;

final class TimezoneCatalog
{
    public static function identifiers(): array
    {
        return array_values(array_unique([
            'UTC',
            ...DateTimeZone::listIdentifiers(DateTimeZone::ALL),
        ]));
    }

    public static function options(): array
    {
        return array_map(fn (string $timezone): array => [
            'value' => $timezone,
            'label' => self::label($timezone),
        ], self::identifiers());
    }

    public static function valid(?string $timezone): bool
    {
        if (blank($timezone)) {
            return false;
        }

        try {
            new DateTimeZone($timezone);

            return true;
        } catch (\Throwable) {
            return false;
        }
    }

    private static function label(string $timezone): string
    {
        return $timezone === 'UTC'
            ? 'UTC'
            : str_replace(['_', '/'], [' ', ' / '], $timezone);
    }
}
