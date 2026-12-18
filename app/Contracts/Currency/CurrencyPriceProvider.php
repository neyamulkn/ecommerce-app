<?php

namespace App\Contracts\Currency;

/**
 * Prices a module keeps with a currency code of their own (catalogue prices such as product prices, not past orders
 * or invoices). When the default currency changes, the CurrencyManager moves every provider to the new code; the
 * amounts stay as they are, since prices are entered in the default currency.
 *
 * Modules register providers from their service provider with:
 * $this->app->tag([ProductCurrencyPriceProvider::class], CurrencyPriceProvider::TAG);
 */
interface CurrencyPriceProvider
{
    public const TAG = 'currency.price-providers';

    /** Unique key, e.g. "ecommerce". */
    public function key(): string;

    /** Shown in the summary, e.g. "Products". */
    public function label(): string;

    /**
     * Set the currency code of every record not in $code yet to $code, amounts unchanged. Runs inside the
     * default-currency transaction. Returns how many records changed.
     */
    public function switchCurrency(string $code): int;
}
