<?php

namespace App\Support;

use Carbon\CarbonImmutable;
use DateTimeInterface;
use DateTimeZone;
use Illuminate\Support\Facades\DB;
use InvalidArgumentException;

final class TimezoneDateTime
{
    public static function toUtc(
        string|DateTimeInterface $value,
        ?string $sourceTimezone = null,
        ?string $format = null,
    ): CarbonImmutable {
        if ($value instanceof DateTimeInterface) {
            return CarbonImmutable::instance($value)->utc();
        }

        $sourceTimezone ??= self::current();
        self::ensureValid($sourceTimezone);

        $dateTime = $format
            ? CarbonImmutable::createFromFormat($format, $value, $sourceTimezone)
            : CarbonImmutable::parse($value, $sourceTimezone);

        return $dateTime->utc();
    }

    public static function current(): string
    {
        $user = auth()->user();

        if ($user?->user_type === 'admin') {
            return business_timezone();
        }

        return $user?->timezone ?: business_timezone();
    }

    public static function normalizeFields(array $data, array $fields, ?string $sourceTimezone = null): array
    {
        foreach ($fields as $field) {
            if (filled($data[$field] ?? null)) {
                $data[$field] = self::toUtc($data[$field], $sourceTimezone);
            }
        }

        return $data;
    }

    public static function startOfDay(?string $date = null, ?string $timezone = null): CarbonImmutable
    {
        $timezone ??= self::current();
        self::ensureValid($timezone);

        return CarbonImmutable::parse($date ?: 'now', $timezone)->startOfDay()->utc();
    }

    public static function endOfDay(?string $date = null, ?string $timezone = null): CarbonImmutable
    {
        $timezone ??= self::current();
        self::ensureValid($timezone);

        return CarbonImmutable::parse($date ?: 'now', $timezone)->endOfDay()->utc();
    }

    public static function reportRange(array $filters, ?string $timezone = null): ?array
    {
        $timezone ??= self::current();

        if (($filters['date_range'] ?? null) === 'custom') {
            $from = $filters['from_date'] ?? null;
            $to = $filters['to_date'] ?? null;

            if (blank($from) && blank($to)) {
                return null;
            }

            $from = $from ?: $to;
            $to = $to ?: $from;

            if ($from > $to) {
                [$from, $to] = [$to, $from];
            }

            return [self::startOfDay($from, $timezone), self::endOfDay($to, $timezone)];
        }

        $now = CarbonImmutable::now($timezone);
        $range = match ((string) ($filters['date_range'] ?? '')) {
            'today' => [$now->startOfDay(), $now->endOfDay()],
            'last_7_days' => [$now->subDays(6)->startOfDay(), $now->endOfDay()],
            'last_30_days' => [$now->subDays(29)->startOfDay(), $now->endOfDay()],
            'last_90_days' => [$now->subDays(89)->startOfDay(), $now->endOfDay()],
            'this_month' => [$now->startOfMonth(), $now->endOfMonth()],
            default => null,
        };

        return $range ? [$range[0]->utc(), $range[1]->utc()] : null;
    }

    /** Convert a trusted timestamp column for calendar grouping without DB timezone tables. */
    public static function localSql(string $column, DateTimeInterface $from, DateTimeInterface $to, ?string $timezone = null): string
    {
        if (! preg_match('/^[a-zA-Z_][a-zA-Z0-9_]*(\.[a-zA-Z_][a-zA-Z0-9_]*)?$/', $column)) {
            throw new InvalidArgumentException('A timestamp column name is required.');
        }

        $timezone ??= self::current();
        self::ensureValid($timezone);
        $zone = new DateTimeZone($timezone);
        $transitions = $zone->getTransitions($from->getTimestamp(), $to->getTimestamp() + 1);
        $offset = (string) $zone->getOffset($from);

        if ($transitions && count($transitions) > 1) {
            $offset = 'CASE';
            foreach (array_slice($transitions, 1) as $index => $transition) {
                $at = CarbonImmutable::createFromTimestampUTC($transition['ts'])->format('Y-m-d H:i:s');
                $offset .= " WHEN {$column} < '{$at}' THEN ".$transitions[$index]['offset'];
            }
            $offset .= ' ELSE '.end($transitions)['offset'].' END';
        }

        return match (DB::connection()->getDriverName()) {
            'sqlite' => "datetime({$column}, printf('%+d seconds', ({$offset})))",
            'pgsql' => "({$column} + ({$offset}) * INTERVAL '1 second')",
            default => "DATE_ADD({$column}, INTERVAL ({$offset}) SECOND)",
        };
    }

    public static function forDisplay(
        string|DateTimeInterface $utcValue,
        ?string $timezone = null,
    ): CarbonImmutable {
        $dateTime = $utcValue instanceof DateTimeInterface
            ? CarbonImmutable::instance($utcValue)
            : CarbonImmutable::parse($utcValue, 'UTC');

        return $dateTime->setTimezone($timezone ?: self::current());
    }

    private static function ensureValid(string $timezone): void
    {
        if (! TimezoneCatalog::valid($timezone)) {
            throw new InvalidArgumentException("Invalid timezone: {$timezone}");
        }
    }
}
