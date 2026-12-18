<?php

namespace App\Services;

use App\Models\Currency;
use App\Models\SiteSetting;
use Carbon\CarbonImmutable;
use Illuminate\Contracts\Cache\Lock;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Illuminate\Validation\ValidationException;

class CurrencyRateApiService
{
    private const SETTINGS_KEY = 'currency_rate_api';

    public const PROVIDER_URL = 'https://www.exchangerate-api.com';

    public const PROVIDERS = [
        'open' => 'ExchangeRate-API (no key)',
        'keyed' => 'ExchangeRate-API',
        'open_exchange_rates' => 'Open Exchange Rates',
        'currencyapi' => 'CurrencyAPI',
    ];

    public function settings(): array
    {
        $settings = $this->stored();

        return [
            'provider' => $settings['provider'],
            'auto_sync' => (bool) $settings['auto_sync'],
            'api_key_configured' => filled($settings['api_key_encrypted'] ?? null),
            'last_synced_at' => $settings['last_synced_at'] ?? null,
            'rate_updated_at' => $settings['rate_updated_at'] ?? null,
            'next_update_at' => $settings['next_update_at'] ?? null,
            'last_status' => $settings['last_status'] ?? null,
            'last_error' => $settings['last_error'] ?? null,
            'updated_count' => (int) ($settings['updated_count'] ?? 0),
            'unsupported_codes' => $settings['unsupported_codes'] ?? [],
        ];
    }

    public function save(array $data): array
    {
        $lock = $this->acquireLock();
        try {
            $settings = $this->stored();
            $oldProvider = $settings['provider'];
            if (! isset(self::PROVIDERS[$data['provider']])) {
                $this->fail('Select a supported exchange rate provider.', 'provider');
            }
            $settings['provider'] = $data['provider'];
            $settings['auto_sync'] = (bool) $data['auto_sync'];
            if ($oldProvider !== $settings['provider'] || ($data['clear_api_key'] ?? false)) {
                $settings['api_key_encrypted'] = null;
            }
            if (filled($data['api_key'] ?? null)) {
                $settings['api_key_encrypted'] = Crypt::encryptString(trim($data['api_key']));
            }
            if ($settings['provider'] !== 'open' && empty($settings['api_key_encrypted'])) {
                $this->fail('Enter your '.self::PROVIDERS[$settings['provider']].' key.', 'api_key');
            }
            if ($oldProvider !== $settings['provider']) {
                $settings['rate_updated_at'] = null;
                $settings['last_synced_at'] = null;
                $settings['last_status'] = null;
                $settings['unsupported_codes'] = [];
                $settings['updated_count'] = 0;
            }
            if ($oldProvider !== $settings['provider'] || filled($data['api_key'] ?? null) || ($data['clear_api_key'] ?? false)) {
                $settings['next_update_at'] = null;
                $settings['last_error'] = null;
            }
            $this->persist($settings);

            return $this->settings();
        } finally {
            $lock->release();
        }
    }

    public function autoSyncEnabled(): bool
    {
        return (bool) $this->stored()['auto_sync'];
    }

    /**
     * Fallback for hosts without a working cron: once an hour at most, a web request refreshes rates
     * that the daily schedule should have updated by now. Failures are recorded on the settings and never surface.
     */
    public function syncIfOverdue(): void
    {
        if (! Cache::add('currency-rate-api:overdue-check', true, 3600)) {
            return;
        }
        try {
            $settings = $this->stored();
            $next = $settings['next_update_at'] ?? null;
            if (! $settings['auto_sync'] || ($next && CarbonImmutable::parse($next)->addHours(2)->isFuture())) {
                return;
            }
            $this->sync();
        } catch (\Throwable) {
            // Saved rates stay as they are; the error is shown on the Currencies page.
        }
    }

    public function sync(): array
    {
        $lock = $this->acquireLock();
        try {
            $settings = $this->stored();
            if (! empty($settings['next_update_at']) && CarbonImmutable::parse($settings['next_update_at'])->isFuture()) {
                return ['settings' => $this->settings(), 'message' => 'Rates are already up to date.'];
            }
            [$endpoint, $headers, $query] = $this->requestOptions($settings);
            try {
                $response = Http::acceptJson()->withHeaders($headers)->connectTimeout(5)->timeout(20)->withOptions(['allow_redirects' => false])->get($endpoint, $query);
            } catch (\Throwable) {
                $this->fail('Could not connect to the exchange rate provider. Saved rates have been kept.');
            }
            $payload = $response->json();
            if (! $response->successful() || ! is_array($payload) || ! empty($payload['error'])
                || ($payload['success'] ?? true) === false
                || (in_array($settings['provider'], ['open', 'keyed'], true) && ($payload['result'] ?? null) !== 'success')) {
                $this->fail(match ($payload['error-type'] ?? null) {
                    'invalid-key' => 'The API key is invalid. Enter a valid key and try again.',
                    'inactive-account' => 'Activate your ExchangeRate-API account and try again.',
                    'quota-reached' => 'The provider request limit has been reached. Saved rates have been kept.',
                    default => 'The exchange rate provider could not update rates. Saved rates have been kept.',
                });
            }
            [$rates, $timestamp] = $this->normalizeRates($settings['provider'], $payload);
            if (! is_array($rates) || ! is_numeric($timestamp)
                || (float) $timestamp <= 0 || (float) $timestamp > now()->addHour()->timestamp || (float) ($rates['USD'] ?? 0) !== 1.0) {
                $this->fail('The provider returned invalid USD reference rates. Saved rates have been kept.');
            }
            $rateDate = CarbonImmutable::createFromTimestamp((int) $timestamp, 'UTC');
            if (! empty($settings['rate_updated_at']) && $rateDate->lt(CarbonImmutable::parse($settings['rate_updated_at']))) {
                $this->fail('The provider returned older rates. Saved rates have been kept.');
            }
            $count = DB::transaction(function () use ($rates, $settings, $rateDate, $payload): int {
                $updates = [];
                $unsupported = [];
                foreach (Currency::query()->lockForUpdate()->get(['id', 'code']) as $currency) {
                    $rate = $rates[$currency->code] ?? null;
                    if ($rate === null) {
                        $unsupported[] = $currency->code;

                        continue;
                    }
                    if (! is_numeric($rate) || ! is_finite((float) $rate) || (float) $rate < 0.00000001 || (float) $rate > 999999999999) {
                        $this->fail('The provider returned an invalid rate. Saved rates have been kept.');
                    }
                    $updates[$currency->id] = round((float) $rate, 8);
                }
                if ($updates === []) {
                    $this->fail('No configured currencies are supported by this provider.');
                }
                $bindings = [];
                foreach ($updates as $id => $rate) {
                    array_push($bindings, $id, $rate);
                }
                $cases = implode(' ', array_fill(0, count($updates), 'WHEN ? THEN ?'));
                $ids = implode(',', array_fill(0, count($updates), '?'));
                DB::update("UPDATE currencies SET exchange_rate = CASE id {$cases} ELSE exchange_rate END, rate_source = ?, rate_updated_at = ?, updated_at = ? WHERE id IN ({$ids})", [
                    ...$bindings, $settings['provider'], $rateDate->toDateTimeString(), now()->toDateTimeString(), ...array_keys($updates),
                ]);
                $nextTimestamp = $payload['time_next_update_unix'] ?? null;
                $nextDate = is_numeric($nextTimestamp) && (int) $nextTimestamp > now()->timestamp && (int) $nextTimestamp < now()->addDays(2)->timestamp
                    ? CarbonImmutable::createFromTimestamp((int) $nextTimestamp, 'UTC') : now()->addDay();
                $this->persist([
                    ...$settings, 'last_synced_at' => now()->toIso8601String(),
                    'rate_updated_at' => $rateDate->toIso8601String(), 'next_update_at' => $nextDate->toIso8601String(),
                    'last_status' => 'success', 'last_error' => null,
                    'updated_count' => count($updates), 'unsupported_codes' => $unsupported,
                ]);

                return count($updates);
            });
            FrontendSettingsService::forgetReferenceData();

            return ['settings' => $this->settings(), 'message' => "Updated {$count} currency rate(s)."];
        } catch (ValidationException $exception) {
            if (isset($settings)) {
                $this->persist([...$settings, 'last_status' => 'error', 'last_error' => collect($exception->errors())->flatten()->first()]);
            }
            throw $exception;
        } finally {
            $lock->release();
        }
    }

    private function requestOptions(array $settings): array
    {
        if ($settings['provider'] === 'open') {
            return ['https://open.er-api.com/v6/latest/USD', [], []];
        }
        try {
            $key = Crypt::decryptString($settings['api_key_encrypted'] ?? '');
        } catch (\Throwable) {
            $this->fail('The saved API key is unavailable. Enter your key again.');
        }

        return match ($settings['provider']) {
            'keyed' => ['https://v6.exchangerate-api.com/v6/'.rawurlencode($key).'/latest/USD', [], []],
            'open_exchange_rates' => ['https://openexchangerates.org/api/latest.json', ['Authorization' => 'Token '.$key], []],
            'currencyapi' => ['https://api.currencyapi.com/v3/latest', ['apikey' => $key], ['base_currency' => 'USD']],
            default => $this->fail('Select a supported exchange rate provider.'),
        };
    }

    /** Normalize each provider response to 1 USD = currency units. */
    private function normalizeRates(string $provider, array $payload): array
    {
        if ($provider === 'currencyapi') {
            if (! is_array($payload['data'] ?? null) || $payload['data'] === []) {
                $this->fail('The provider returned invalid rates. Saved rates have been kept.');
            }
            $rates = [];
            foreach (($payload['data'] ?? []) as $code => $currency) {
                $rates[$code] = is_array($currency) ? ($currency['value'] ?? null) : null;
            }
            $date = data_get($payload, 'meta.last_updated_at');
            try {
                $timestamp = is_string($date) && $date !== '' ? CarbonImmutable::parse($date)->timestamp : null;
            } catch (\Throwable) {
                $timestamp = null;
            }
            // This endpoint is explicitly requested in USD, which may be omitted from its data.
            $rates['USD'] ??= 1;

            return [$rates, $timestamp];
        }
        $rates = $payload['rates'] ?? $payload['conversion_rates'] ?? null;
        $timestamp = $payload['timestamp'] ?? $payload['time_last_update_unix'] ?? null;
        $base = $payload['base'] ?? $payload['base_code'] ?? null;
        if (! is_array($rates) || $base !== 'USD') {
            $this->fail('The provider returned invalid rates. Saved rates have been kept.');
        }

        return [$rates, $timestamp];
    }

    private function stored(): array
    {
        return [
            // Out of the box: the keyless provider, updated daily, so every site has live rates without setup.
            'provider' => 'open', 'auto_sync' => true, 'api_key_encrypted' => null,
            ...(SiteSetting::query()->where('key', self::SETTINGS_KEY)->whereNull('lang')->first()?->value ?? []),
        ];
    }

    private function persist(array $settings): void
    {
        SiteSettingService::updateOrCreate(self::SETTINGS_KEY, $settings);
    }

    private function acquireLock(): Lock
    {
        $lock = Cache::lock('currency-rate-api-sync', 60);
        if (! $lock->get()) {
            $this->fail('An exchange rate update is already running. Please try again shortly.');
        }

        return $lock;
    }

    private function fail(string $message, string $field = 'sync'): never
    {
        throw ValidationException::withMessages([$field => $message]);
    }
}
