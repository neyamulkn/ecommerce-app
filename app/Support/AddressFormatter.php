<?php

namespace App\Support;

class AddressFormatter
{
    /**
     * @param  array{
     *     address?: mixed,
     *     area?: mixed,
     *     city?: mixed,
     *     district?: mixed,
     *     state?: mixed,
     *     postal_code?: mixed,
     *     country?: mixed
     * }  $parts
     */
    public static function format(array $parts): ?string
    {
        $address = self::value($parts['address'] ?? null);
        $city = self::value($parts['city'] ?? null);
        $state = self::value($parts['state'] ?? null);
        $cityMatchesState = $city !== null && $state !== null
            && mb_strtolower($city) === mb_strtolower($state);
        $locality = self::uniqueValues([
            $address,
            $parts['area'] ?? null,
            $cityMatchesState ? null : $city,
            $parts['district'] ?? null,
        ], []);
        $region = self::uniqueValues([
            $state,
            $parts['country'] ?? null,
        ], $locality);
        $postalCode = self::value($parts['postal_code'] ?? null);

        if ($postalCode !== null && ! self::contains([...$locality, ...$region], $postalCode)) {
            if ($state !== null && $region !== [] && $region[0] === $state) {
                $region[0] .= ' '.$postalCode;
            } elseif ($locality !== []) {
                $lastIndex = array_key_last($locality);
                $locality[$lastIndex] .= ' '.$postalCode;
            } elseif ($region !== []) {
                $region[0] .= ' '.$postalCode;
            } else {
                $locality[] = $postalCode;
            }
        }

        $lines = array_filter([
            implode(', ', $locality),
            implode(', ', $region),
        ], static fn (string $line): bool => $line !== '');

        return $lines === [] ? null : implode(PHP_EOL, $lines);
    }

    /** @param array<int, mixed> $values */
    private static function uniqueValues(array $values, array $existingLines): array
    {
        $result = [];

        foreach ($values as $value) {
            $normalized = self::value($value);
            if ($normalized === null || self::contains([...$existingLines, ...$result], $normalized)) {
                continue;
            }

            $result[] = $normalized;
        }

        return $result;
    }

    private static function contains(array $values, string $needle): bool
    {
        $needle = mb_strtolower($needle);

        foreach ($values as $value) {
            if (str_contains(mb_strtolower((string) $value), $needle)) {
                return true;
            }
        }

        return false;
    }

    private static function value(mixed $value): ?string
    {
        if (! is_scalar($value)) {
            return null;
        }

        $value = trim(preg_replace('/\s+/', ' ', (string) $value) ?? '');

        return $value === '' ? null : $value;
    }
}
