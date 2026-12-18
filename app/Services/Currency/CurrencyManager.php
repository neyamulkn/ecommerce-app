<?php

namespace App\Services\Currency;

use App\Contracts\Currency\CurrencyPriceProvider;
use Illuminate\Support\Collection;

/**
 * One place for what a default-currency switch means across modules: every module's prices (registered as
 * CurrencyPriceProvider) move to the new currency code. Amounts are not converted.
 */
class CurrencyManager
{
    /** @var Collection<string, CurrencyPriceProvider> */
    private Collection $providers;

    /** @param iterable<CurrencyPriceProvider> $providers */
    public function __construct(iterable $providers)
    {
        $this->providers = collect($providers)
            ->filter(fn (mixed $provider): bool => $provider instanceof CurrencyPriceProvider)
            ->keyBy(fn (CurrencyPriceProvider $provider): string => $provider->key());
    }

    /** @return Collection<string, CurrencyPriceProvider> */
    public function providers(): Collection
    {
        return $this->providers;
    }

    /**
     * Move every module's prices to $code. Call inside the transaction that makes $code the default,
     * so prices and the default currency change together.
     *
     * @return array<string, array{label: string, switched: int}>
     */
    public function switchCurrency(string $code): array
    {
        $code = strtoupper(trim($code));

        return $this->providers
            ->map(fn (CurrencyPriceProvider $provider): array => ['label' => $provider->label(), 'switched' => $provider->switchCurrency($code)])
            ->all();
    }
}
