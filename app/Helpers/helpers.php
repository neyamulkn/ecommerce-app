<?php

use App\Models\ActivityTimeline;
use App\Models\Currency;
use App\Models\SiteSetting;
use App\Services\ActivityTimelineService;
use App\Support\TimezoneCatalog;
use App\Support\TimezoneDateTime;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

if (! function_exists('site_settings')) {

    function site_settings($key = null, $default = null, $lang = null, $cache = false)
    {

        if (! $key) {
            return $default;
        }

        $lang = $lang ?? app()->getLocale();
        // Split dot notation
        $segments = explode('.', $key);
        $mainKey = array_shift($segments);
        $subKey = implode('.', $segments);

        $cacheKey = "setting_{$mainKey}";
        // cache()->forget($cacheKey);

        $loadMainKey = function () use ($mainKey) {

            $settings = SiteSetting::where('key', $mainKey)
                ->select('lang', 'value')
                ->get();

            $formatted = [];

            foreach ($settings as $setting) {

                $value = $setting->value;

                if (is_string($value)) {
                    $decoded = json_decode($value, true);
                    if (json_last_error() === JSON_ERROR_NONE) {
                        $value = $decoded;
                    }
                }

                $formatted[$setting->lang ?? 'default'] = $value;
            }

            return $formatted;
        };

        // Load only this main key (cached or not)
        $allLangValues = $cache
            ? cache()->rememberForever($cacheKey, $loadMainKey)
            : $loadMainKey();

        // Language priority
        $value = $allLangValues[$lang]
            ?? $allLangValues['default']
            ?? null;

        if ($value === null) {
            return $default;
        }

        if (! $subKey) {
            return $value;
        }

        return data_get($value, $subKey, $default);
    }
}
function createSlug($table, $slug, $field = 'slug')
{
    $slug = Str::slug(strtolower(trim($slug)));
    $slug = (preg_replace("/[?.,'&\/]+/", '', trim($slug)));
    $slug = (preg_replace('/[--]+/', '-', trim($slug)));

    if (empty($slug)) {
        $slug = 'item';
    }

    $allSlugs = DB::table($table)->where($field, 'like', $slug.'%')
        ->pluck($field)
        ->toArray();

    if (! in_array($slug, $allSlugs)) {
        return $slug;
    }

    $counter = 1;
    while (in_array($slug.'-'.$counter, $allSlugs)) {
        $counter++;
    }

    return $slug.'-'.$counter;
}

function defaultLang()
{
    return site_settings('default_language') ?? config('app.locale', 'en');
}

function admin_date_format(): string
{
    return (string) site_settings('site_settings.date_format', 'M d, Y', null, true);
}

function admin_time_format(): string
{
    return (string) site_settings('site_settings.time_format', 'h:i A', null, true);
}

function admin_datetime_format(): string
{
    return trim(admin_date_format().' '.admin_time_format());
}

function business_timezone(): string
{
    $applicationTimezone = (string) config('app.timezone', 'UTC');
    $timezone = (string) site_settings(
        'site_settings.business_timezone',
        $applicationTimezone,
        null,
        true,
    );

    $timezone = [
        'utc' => 'UTC',
        'est' => 'America/New_York',
        'pst' => 'America/Los_Angeles',
        'bdt' => 'Asia/Dhaka',
    ][strtolower($timezone)] ?? $timezone;

    if (TimezoneCatalog::valid($timezone)) {
        return $timezone;
    }

    return TimezoneCatalog::valid($applicationTimezone) ? $applicationTimezone : 'UTC';
}

function display_timezone(): string
{
    return TimezoneDateTime::current();
}

function admin_format_date($value, ?string $fallback = '-'): string
{
    if (blank($value)) {
        return $fallback;
    }

    return TimezoneDateTime::forDisplay($value)
        ->format(admin_date_format());
}

function admin_format_time($value, ?string $fallback = '-'): string
{
    if (blank($value)) {
        return $fallback;
    }

    return TimezoneDateTime::forDisplay($value)
        ->format(admin_time_format());
}

function admin_format_datetime($value, ?string $fallback = '-'): string
{
    if (blank($value)) {
        return $fallback;
    }

    return TimezoneDateTime::forDisplay($value)
        ->format(admin_datetime_format());
}

if (! function_exists('format_currency')) {
    function format_currency($amount, $currency = null, array $options = []): string
    {
        if ($amount === null || $amount === '' || ! is_numeric($amount)) {
            return (string) ($options['fallback'] ?? '-');
        }

        static $currencyCache = [];
        static $defaultCurrencyCode;

        $fallbackCode = 'USD';
        $currencyData = [];

        if (is_string($currency)) {
            $currencyData['code'] = strtoupper($currency);
        } elseif (is_array($currency)) {
            $currencyData = $currency;
        } elseif (is_object($currency)) {
            $currencyData = method_exists($currency, 'toArray')
                ? $currency->toArray()
                : get_object_vars($currency);
        }

        if (! isset($defaultCurrencyCode)) {
            $defaultCurrencyCode = strtoupper((string) data_get(
                site_settings('site_settings', [], null, true),
                'currency',
                ''
            ));

            if ($defaultCurrencyCode === '') {
                $defaultCurrencyCode = Currency::query()
                    ->active()
                    ->where('is_base', true)
                    ->value('code') ?: $fallbackCode;
            }
        }

        $code = strtoupper((string) (
            $currencyData['code']
            ?? $currencyData['value']
            ?? $defaultCurrencyCode
            ?? $fallbackCode
        ));

        if (! array_key_exists($code, $currencyCache)) {
            $currencyCache[$code] = Currency::query()
                ->withTrashed()
                ->where('code', $code)
                ->first([
                    'code',
                    'symbol',
                    'symbol_position',
                    'decimal_places',
                    'decimal_separator',
                    'thousand_separator',
                ])
                ?->toArray() ?? [];
        }

        $format = array_merge([
            'code' => $code ?: $fallbackCode,
            'symbol' => $code ?: $fallbackCode,
            'symbol_position' => 'before',
            'decimal_places' => 0,
            'decimal_separator' => '.',
            'thousand_separator' => ',',
        ], $currencyCache[$code], $currencyData, $options);

        $format['code'] = strtoupper((string) ($format['code'] ?: $fallbackCode));
        $format['symbol'] = (string) ($format['symbol'] ?: $format['code']);
        $format['symbol_position'] = in_array($format['symbol_position'], ['before', 'after'], true)
            ? $format['symbol_position']
            : 'before';
        $format['decimal_places'] = max(0, min(8, (int) $format['decimal_places']));
        if (! array_key_exists('decimal_places', $options) && (float) $amount !== round((float) $amount, 0)) {
            $format['decimal_places'] = max(2, $format['decimal_places']);
        }
        $format['decimal_separator'] = (string) ($format['decimal_separator'] ?? '.');
        $format['thousand_separator'] = (string) ($format['thousand_separator'] ?? ',');

        $value = number_format(
            (float) $amount,
            $format['decimal_places'],
            $format['decimal_separator'],
            $format['thousand_separator']
        );

        if (($options['symbol'] ?? true) === false) {
            return $value;
        }

        $symbol = is_string($options['symbol'] ?? null)
            ? $options['symbol']
            : $format['symbol'];
        $spaceOption = $options['space'] ?? null;

        if (is_string($spaceOption)) {
            $spacer = $spaceOption;
        } elseif ($spaceOption === true) {
            $spacer = ' ';
        } elseif ($spaceOption === false) {
            $spacer = '';
        } elseif ($symbol === $format['code'] || $format['symbol_position'] === 'after') {
            $spacer = ' ';
        } else {
            $spacer = '';
        }

        $formatted = $format['symbol_position'] === 'after'
            ? $value.$spacer.$symbol
            : $symbol.$spacer.$value;

        if (! ($options['show_code'] ?? $options['showCode'] ?? false)) {
            return $formatted;
        }

        return ($options['code_position'] ?? $options['codePosition'] ?? 'after') === 'before'
            ? $format['code'].' '.$formatted
            : $formatted.' '.$format['code'];
    }
}

function updateEnvValue(string $key, string $value): void
{
    $envPath = base_path('.env');

    if (! file_exists($envPath) || ! is_writable($envPath)) {
        throw new RuntimeException('.env file not found or not writable');
    }

    // If contains spaces or special chars → wrap in quotes
    if (preg_match('/\s|"|\'/', $value)) {
        $value = '"'.addslashes($value).'"';
    }

    $lines = file($envPath, FILE_IGNORE_NEW_LINES);

    $found = false;

    foreach ($lines as $index => $line) {
        // Skip empty lines & comments
        if (trim($line) === '' || str_starts_with(trim($line), '#')) {
            continue;
        }

        // Match key
        if (str_starts_with($line, $key.'=')) {
            $lines[$index] = "{$key}={$value}";
            $found = true;
            break;
        }
    }

    // If key not found → append
    if (! $found) {
        $lines[] = "{$key}={$value}";
    }

    // Write safely (LOCK_EX prevents race conditions)
    file_put_contents($envPath, implode(PHP_EOL, $lines).PHP_EOL, LOCK_EX);
}

if (! function_exists('activity_timeline')) {
    function activity_timeline(string $eventKey, ?Model $subject = null, array $payload = [])
    {
        return app(ActivityTimelineService::class)->record(
            eventKey: $eventKey,
            subject: $subject,
            subjectType: $payload['subject_type'] ?? null,
            moduleKey: $payload['module_key'] ?? null,
            title: $payload['title'] ?? null,
            description: $payload['description'] ?? null,
            userId: $payload['user_id'] ?? auth()->id(),
            group: $payload['group'] ?? 'general',
            type: $payload['type'] ?? 'event',
            key: $payload['key'] ?? null,
            data: $payload['data'] ?? [],
            oldValues: $payload['old_values'] ?? null,
            newValues: $payload['new_values'] ?? null,
            icon: $payload['icon'] ?? null,
            color: $payload['color'] ?? null,
            visibility: $payload['visibility'] ?? ActivityTimeline::VISIBILITY_INTERNAL,
        );
    }
}
