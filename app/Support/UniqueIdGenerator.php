<?php

namespace App\Support;

use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use RuntimeException;

class UniqueIdGenerator
{
    public const SEQUENCE = 'sequence';
    public const DATE_SEQUENCE = 'date_sequence';
    public const RANDOM = 'random';
    public const DATE_RANDOM = 'date_random';
    public const UUID = 'uuid';
    public const ULID = 'ulid';

    public static function generate(
        string $table,
        string $column,
        string $prefix,
        int $length = 6,
        string $strategy = self::SEQUENCE,
        ?string $dateFormat = null,
        ?string $module = null,
        ?string $key = null,
    ): string {
        $key ??= "{$table}.{$column}";
        $strategy = strtolower(trim($strategy));

        $generator = self::getOrCreateGenerator(
            key: $key,
            table: $table,
            column: $column,
            prefix: $prefix,
            length: $length,
            strategy: $strategy,
            dateFormat: $dateFormat,
            module: $module,
        );

        return match ($generator->strategy) {
            self::SEQUENCE => self::sequence($generator),
            self::DATE_SEQUENCE => self::dateSequence($generator),
            self::RANDOM => self::random($generator),
            self::DATE_RANDOM => self::dateRandom($generator),
            self::UUID => self::uuid($generator),
            self::ULID => self::ulid($generator),
            default => throw new RuntimeException("Invalid strategy: {$generator->strategy}"),
        };
    }

    private static function getOrCreateGenerator(
        string $key,
        string $table,
        string $column,
        string $prefix,
        int $length,
        string $strategy,
        ?string $dateFormat,
        ?string $module,
    ): object {
        $generator = DB::table('code_generators')
            ->where('key', $key)
            ->where('is_active', true)
            ->first();

        if ($generator) {
            return $generator;
        }

        DB::table('code_generators')->insert([
            'key' => $key,
            'module' => $module,
            'table_name' => $table,
            'column_name' => $column,
            'prefix' => strtoupper(trim($prefix)),
            'length' => $length,
            'strategy' => $strategy,
            'date_format' => $dateFormat,
            'last_number' => in_array($strategy, [self::SEQUENCE, self::DATE_SEQUENCE], true) ? 0 : null,
            'is_active' => true,
            'created_at' => now(),
            'updated_at' => now(),
        ]);

        return DB::table('code_generators')
            ->where('key', $key)
            ->first();
    }

    private static function sequence(object $generator): string
    {
        return DB::transaction(function () use ($generator) {
            $row = self::lockGenerator($generator->id);
            $next = ((int) $row->last_number) + 1;

            for ($attempt = 1; $attempt <= 100; $attempt++) {
                $code = $row->prefix . self::formatNumber($next, (int) $row->length);

                if (! self::exists($row->table_name, $row->column_name, $code)) {
                    self::updateLastNumber($row->id, $next);

                    return $code;
                }

                $next++;
            }

            throw new RuntimeException("Unable to generate sequence ID for {$row->table_name}.{$row->column_name}");
        });
    }

    private static function dateSequence(object $generator): string
    {
        return DB::transaction(function () use ($generator) {
            $row = self::lockGenerator($generator->id);
            $date = now()->format($row->date_format ?: 'Ymd');
            $next = ((int) $row->last_number) + 1;

            for ($attempt = 1; $attempt <= 100; $attempt++) {
                $code = $row->prefix
                    . $date
                    . '-'
                    . self::formatNumber($next, (int) $row->length);

                if (! self::exists($row->table_name, $row->column_name, $code)) {
                    self::updateLastNumber($row->id, $next);

                    return $code;
                }

                $next++;
            }

            throw new RuntimeException("Unable to generate date sequence ID for {$row->table_name}.{$row->column_name}");
        });
    }

    private static function random(object $generator): string
    {
        $startNumber = self::randomNumber((int) $generator->length);

        return self::findAvailableIncrementalCode(
            table: $generator->table_name,
            column: $generator->column_name,
            prefix: $generator->prefix,
            startNumber: $startNumber,
            minimumLength: (int) $generator->length,
        );
    }

    private static function dateRandom(object $generator): string
    {
        $date = now()->format($generator->date_format ?: 'Ymd');

        return self::findAvailableIncrementalCode(
            table: $generator->table_name,
            column: $generator->column_name,
            prefix: $generator->prefix . $date . '-',
            startNumber: self::randomNumber((int) $generator->length),
            minimumLength: (int) $generator->length,
        );
    }

    private static function uuid(object $generator): string
    {
        for ($attempt = 1; $attempt <= 20; $attempt++) {
            $code = $generator->prefix . Str::uuid();

            if (! self::exists($generator->table_name, $generator->column_name, $code)) {
                return $code;
            }
        }

        throw new RuntimeException("Unable to generate UUID for {$generator->table_name}.{$generator->column_name}");
    }

    private static function ulid(object $generator): string
    {
        for ($attempt = 1; $attempt <= 20; $attempt++) {
            $code = $generator->prefix . Str::ulid();

            if (! self::exists($generator->table_name, $generator->column_name, $code)) {
                return $code;
            }
        }

        throw new RuntimeException("Unable to generate ULID for {$generator->table_name}.{$generator->column_name}");
    }

    private static function findAvailableIncrementalCode(
        string $table,
        string $column,
        string $prefix,
        int $startNumber,
        int $minimumLength,
        int $maxAttempts = 100
    ): string {
        $number = $startNumber;

        for ($attempt = 1; $attempt <= $maxAttempts; $attempt++) {
            $code = $prefix . self::formatNumber($number, $minimumLength);

            if (! self::exists($table, $column, $code)) {
                return $code;
            }

            $number++;
        }

        throw new RuntimeException("Unable to generate unique ID for {$table}.{$column}");
    }

    private static function lockGenerator(int $id): object
    {
        return DB::table('code_generators')
            ->where('id', $id)
            ->lockForUpdate()
            ->first();
    }

    private static function updateLastNumber(int $id, int $number): void
    {
        DB::table('code_generators')
            ->where('id', $id)
            ->update([
                'last_number' => $number,
                'updated_at' => now(),
            ]);
    }

    private static function exists(string $table, string $column, string $code): bool
    {
        return DB::table($table)
            ->where($column, $code)
            ->exists();
    }

    private static function randomNumber(int $length): int
    {
        return random_int(
            10 ** ($length - 1),
            (10 ** $length) - 1
        );
    }

    private static function formatNumber(int $number, int $minimumLength): string
    {
        return str_pad((string) $number, $minimumLength, '0', STR_PAD_LEFT);
    }
}
