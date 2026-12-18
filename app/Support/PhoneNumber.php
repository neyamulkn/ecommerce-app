<?php

namespace App\Support;

class PhoneNumber
{
    public static function normalize(?string $phone): ?string
    {
        $digits = preg_replace('/\D+/', '', (string) $phone);

        if (! $digits) {
            return null;
        }

        if (str_starts_with($digits, '00')) {
            $digits = substr($digits, 2);
        }

        return '+'.$digits;
    }

    public static function candidates(?string $phone): array
    {
        $normalized = self::normalize($phone);

        if (! $normalized) {
            return [];
        }

        $digits = ltrim($normalized, '+');
        $candidates = [$normalized, $digits];

        if (str_starts_with($digits, '880') && strlen($digits) === 13) {
            $candidates[] = '0'.substr($digits, 3);
        }

        return array_values(array_unique($candidates));
    }

    public static function matches(?string $left, ?string $right): bool
    {
        return count(array_intersect(self::candidates($left), self::candidates($right))) > 0;
    }
}
