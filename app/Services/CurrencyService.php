<?php

namespace App\Services;

use App\Models\Currency;
use App\Services\Currency\CurrencyManager;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class CurrencyService
{
    private const FALLBACK_CURRENCY = 'USD';

    public const REFERENCE_CURRENCY = 'USD';

    /** @var array<string, array{label: string, switched: int}> */
    private array $lastCurrencySwitch = [];

    public function list(array $filters = []): LengthAwarePaginator
    {
        return Currency::query()
            ->when($filters['search'] ?? null, function ($query, string $search): void {
                $query->where(function ($query) use ($search): void {
                    $query
                        ->where('code', 'like', "%{$search}%")
                        ->orWhere('name', 'like', "%{$search}%")
                        ->orWhere('symbol', 'like', "%{$search}%");
                });
            })
            ->when($filters['status'] ?? null, fn ($query, string $status) => $query->where('status', $status))
            ->orderByDesc('is_base')
            ->orderBy('code')
            ->paginate((int) ($filters['per_page'] ?? 15));
    }

    public function options(?string $baseCode = null): array
    {
        $baseCode ??= $this->defaultCode();
        $currencies = Currency::query()
            ->active()
            ->orderByDesc('is_base')
            ->orderBy('code')
            ->get(['id', 'code', 'name', 'symbol', 'is_base', 'exchange_rate', 'rate_source', 'rate_updated_at']);
        $baseCurrency = $currencies->firstWhere('code', $baseCode);
        $baseRate = $baseCode === self::REFERENCE_CURRENCY ? 1.0
            : (float) ($currencies->firstWhere('code', $baseCode)?->exchange_rate ?? 0);

        return $currencies->map(function (Currency $currency) use ($baseCode, $baseRate, $baseCurrency): array {
            $referenceRate = $currency->code === self::REFERENCE_CURRENCY ? 1.0 : (float) $currency->exchange_rate;

            return [
                'id' => $currency->id,
                'value' => $currency->code,
                'label' => "{$currency->code} - {$currency->name}",
                'symbol' => $currency->symbol,
                'is_base' => $currency->is_base,
                'exchange_rate' => $currency->code === $baseCode ? 1.0
                    : ($referenceRate > 0 && $baseRate > 0 ? round($baseRate / $referenceRate, 8) : null),
                'rate_currency' => $baseCode,
                'reference_currency' => self::REFERENCE_CURRENCY,
                'reference_rate' => $referenceRate > 0 ? $referenceRate : null,
                'rate_updated_at' => $currency->rate_updated_at?->toIso8601String(),
                'rate_provider_url' => ($currency->code !== self::REFERENCE_CURRENCY && $currency->rate_source === 'open')
                    || ($baseCode !== self::REFERENCE_CURRENCY && $baseCurrency?->rate_source === 'open') ? CurrencyRateApiService::PROVIDER_URL : null,
            ];
        })->all();
    }

    public function activeCurrencies(): Collection
    {
        return Currency::query()
            ->active()
            ->orderByDesc('is_base')
            ->orderBy('code')
            ->get();
    }

    /** Initialize a missing USD reference rate without replacing a saved rate. */
    public function rememberMissingRate(string $code, float $documentRate, float $baseReferenceRate): void
    {
        if ($code === self::REFERENCE_CURRENCY || $baseReferenceRate <= 0) {
            return;
        }
        // Document rate: 1 selected currency = documentRate business currency.
        $referenceRate = round($baseReferenceRate / $documentRate, 8);
        if (! is_finite($referenceRate) || $referenceRate < 0.00000001 || $referenceRate > 999999999999) {
            throw ValidationException::withMessages(['exchange_rate' => 'This rate cannot be stored with the supported currency precision.']);
        }
        $updated = Currency::query()->active()->where('code', $code)->whereNull('exchange_rate')->update([
            'exchange_rate' => $referenceRate,
            'rate_source' => 'manual',
            'rate_updated_at' => now(),
        ]);
        if ($updated) {
            FrontendSettingsService::forgetReferenceData();
        }
    }

    public function defaultCurrency(): ?Currency
    {
        $code = $this->configuredCode();

        if ($code !== '') {
            $currency = Currency::query()
                ->active()
                ->where('code', $code)
                ->first();

            if ($currency) {
                return $currency;
            }
        }

        return Currency::query()
            ->active()
            ->where('is_base', true)
            ->first();
    }

    public function defaultCode(): string
    {
        return strtoupper($this->defaultCurrency()?->code ?? self::FALLBACK_CURRENCY);
    }

    public function resolveCode(?string $currency): string
    {
        $code = strtoupper(trim((string) $currency));

        return $code !== '' ? $code : $this->defaultCode();
    }

    /** Converts with the saved rates, or null when one of the two currencies has no rate. */
    public function convert(float $amount, string $from, string $to): ?float
    {
        if ($from === $to) {
            return $amount;
        }

        // Saved rates say how much one unit of the reference currency is worth.
        $rates = Currency::query()->active()->whereIn('code', [$from, $to])->pluck('exchange_rate', 'code');
        $rate = fn (string $code): float => $code === self::REFERENCE_CURRENCY ? 1.0 : (float) ($rates[$code] ?? 0);

        return $rate($from) > 0 && $rate($to) > 0 ? $amount * $rate($to) / $rate($from) : null;
    }

    public function create(array $data): Currency
    {
        $currency = DB::transaction(function () use ($data): Currency {
            $data = $this->normalizePayload($data);
            $currency = Currency::query()->create($data);

            if ($data['is_base']) {
                $currency = $this->synchronizeBaseCurrency($currency->code);
                $this->updateConfiguredCurrency($currency);
            }

            return $currency;
        });

        if ($currency->is_base) {
            SiteSettingService::forgetCache('site_settings');
        }

        return $currency;
    }

    public function update(Currency $currency, array $data): Currency
    {
        $becomesBase = (bool) ($data['is_base'] ?? $currency->is_base) && ! $currency->is_base;

        $currency = DB::transaction(function () use ($currency, $data, $becomesBase): Currency {
            $data = $this->normalizePayload($data, $currency);
            if ($currency->code === $this->defaultCode()
                && ($data['code'] !== $currency->code || $data['status'] !== Currency::STATUS_ACTIVE)) {
                throw ValidationException::withMessages([
                    'currency' => 'The default currency cannot be renamed or deactivated.',
                ]);
            }

            if ($currency->is_base && ! $data['is_base']) {
                throw ValidationException::withMessages([
                    'is_base' => 'Choose another default currency before removing this default flag.',
                ]);
            }

            if ($currency->is_base && $data['status'] !== Currency::STATUS_ACTIVE) {
                throw ValidationException::withMessages([
                    'status' => 'Default currency must remain active.',
                ]);
            }

            $currency->update($data);

            if ($becomesBase) {
                $currency = $this->synchronizeBaseCurrency($currency->code);
                $this->updateConfiguredCurrency($currency);
            }

            return $currency->refresh();
        });

        if ($becomesBase) {
            SiteSettingService::forgetCache('site_settings');
        }

        return $currency;
    }

    public function delete(Currency $currency): void
    {
        if ($currency->code === $this->defaultCode()) {
            throw ValidationException::withMessages([
                'currency' => 'The default currency cannot be deleted.',
            ]);
        }

        if ($currency->is_base) {
            throw ValidationException::withMessages([
                'currency' => 'Default currency cannot be deleted.',
            ]);
        }

        $currency->delete();
    }

    public function setBase(Currency $currency): Currency
    {
        $currency = DB::transaction(function () use ($currency): Currency {
            $currency = $this->synchronizeBaseCurrency($currency->code);
            $this->updateConfiguredCurrency($currency);

            return $currency;
        });

        SiteSettingService::forgetCache('site_settings');

        return $currency;
    }

    public function synchronizeBaseCurrency(string $code): Currency
    {
        $code = strtoupper(trim($code));

        $currency = Currency::query()
            ->active()
            ->where('code', $code)
            ->firstOrFail();

        if ($currency->code !== self::REFERENCE_CURRENCY && (float) $currency->exchange_rate <= 0) {
            throw ValidationException::withMessages([
                'exchange_rate' => 'Set this currency’s USD reference rate before selecting it as the business currency.',
            ]);
        }
        Currency::query()->whereKeyNot($currency->id)->update(['is_base' => false]);
        $currency->update([
            'is_base' => true,
            'exchange_rate' => $currency->code === self::REFERENCE_CURRENCY ? 1 : $currency->exchange_rate,
            'status' => Currency::STATUS_ACTIVE,
        ]);

        // Module prices move to the default currency with their amounts unchanged; records already in it stay put.
        $this->lastCurrencySwitch = app(CurrencyManager::class)->switchCurrency($currency->code);

        return $currency->refresh();
    }

    /**
     * What the last default-currency switch moved, per module: [key => [label, switched]].
     *
     * @return array<string, array{label: string, switched: int}>
     */
    public function lastCurrencySwitch(): array
    {
        return $this->lastCurrencySwitch;
    }

    private function normalizePayload(array $data, ?Currency $currency = null): array
    {
        $isBase = (bool) ($data['is_base'] ?? $currency?->is_base ?? false);
        $code = strtoupper(trim((string) $data['code']));
        $rate = $code === self::REFERENCE_CURRENCY ? 1 : ($data['exchange_rate'] ?? $currency?->exchange_rate);
        if (isset($data['business_exchange_rate'])) {
            $rate = $this->referenceRateFromBusinessRate($code, $data, $currency);
        }

        return [
            'code' => $code,
            'exchange_rate' => $rate,
            ...($currency === null || (float) $rate !== (float) $currency->exchange_rate
                ? ['rate_source' => 'manual', 'rate_updated_at' => now()] : []),
            'name' => trim((string) $data['name']),
            'symbol' => trim((string) $data['symbol']),
            'symbol_position' => $data['symbol_position'],
            'decimal_places' => (int) $data['decimal_places'],
            'decimal_separator' => (string) $data['decimal_separator'],
            'thousand_separator' => (string) $data['thousand_separator'],
            'is_base' => $isBase,
            'status' => $isBase ? Currency::STATUS_ACTIVE : $data['status'],
        ];
    }

    private function referenceRateFromBusinessRate(string $code, array $data, ?Currency $currency): float|string|null
    {
        $baseCode = $this->defaultCode();
        if (strtoupper($data['rate_currency'] ?? '') !== $baseCode) {
            throw ValidationException::withMessages(['rate_currency' => 'The default currency changed. Reload this page before saving.']);
        }
        $businessRate = (float) $data['business_exchange_rate'];
        if (! is_finite($businessRate) || $businessRate < 0.00000001 || $businessRate > 999999999999) {
            throw ValidationException::withMessages(['business_exchange_rate' => 'Enter a positive exchange rate.']);
        }
        if ($code === $baseCode) {
            if ($businessRate !== 1.0) {
                throw ValidationException::withMessages(['business_exchange_rate' => 'The default currency exchange rate must be 1.']);
            }

            return $code === self::REFERENCE_CURRENCY ? 1.0 : $currency?->exchange_rate;
        }
        $base = Currency::query()->active()->where('code', $baseCode)->lockForUpdate()->firstOrFail();
        // Editing USD against a non-USD default sets that default's USD reference rate.
        if ($code === self::REFERENCE_CURRENCY) {
            if ((float) $base->exchange_rate !== $businessRate) {
                $base->update(['exchange_rate' => $businessRate, 'rate_source' => 'manual', 'rate_updated_at' => now()]);
            }

            return 1.0;
        }
        $baseRate = $baseCode === self::REFERENCE_CURRENCY ? 1.0 : (float) $base->exchange_rate;
        $referenceRate = $baseRate > 0 ? round($baseRate / $businessRate, 8) : 0;
        if (! is_finite($referenceRate) || $referenceRate < 0.00000001 || $referenceRate > 999999999999) {
            throw ValidationException::withMessages(['business_exchange_rate' => 'Set the USD exchange rate first, or enter a rate within the supported precision.']);
        }

        return $referenceRate;
    }

    private function updateConfiguredCurrency(Currency $currency): void
    {
        $settings = site_settings('site_settings', [], null, true);
        $settings = is_array($settings) ? $settings : [];
        $settings['currency'] = $currency->code;

        SiteSettingService::updateOrCreate('site_settings', $settings);
    }

    private function configuredCode(): string
    {
        return strtoupper((string) data_get(
            site_settings('site_settings', [], null, true),
            'currency',
            '',
        ));
    }
}
