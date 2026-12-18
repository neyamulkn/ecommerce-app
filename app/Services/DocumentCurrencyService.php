<?php

namespace App\Services;

use App\Models\Invoice;
use App\Models\PaymentTransaction;
use App\Services\Invoice\CommercialItemCalculator;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Validation\ValidationException;

class DocumentCurrencyService
{
    public function __construct(
        private readonly CurrencyService $currencies,
        private readonly CommercialItemCalculator $calculator,
    ) {}

    /** Convert form money to business currency; percentages and quantities remain unchanged. */
    public function prepare(array $data, ?Model $document = null): array
    {
        $base = $document?->currency_snapshot['base_currency'] ?? $this->currencies->defaultCode();
        $code = $this->currencies->resolveCode($data['currency'] ?? $document?->currency_snapshot['currency'] ?? $base);
        $currencyOptions = collect($this->currencies->options($base));
        $currency = $currencyOptions->firstWhere('value', $code);
        if (! $currency) {
            throw ValidationException::withMessages(['currency' => 'Select an active currency.']);
        }
        $savedRate = ($document?->currency_snapshot['currency'] ?? null) === $code
            ? ($document->currency_snapshot['rate'] ?? null) : null;
        $rate = $code === $base ? 1 : ($data['exchange_rate'] ?? $savedRate ?? $currency['exchange_rate']);
        if (! is_numeric($rate) || (float) $rate < 0.00000001 || (float) $rate > 999999999999) {
            throw ValidationException::withMessages(['exchange_rate' => 'Enter a positive conversion rate for this currency.']);
        }
        $rate = round((float) $rate, 8);
        $rateProviderUrl = $savedRate !== null && abs($rate - (float) $savedRate) < 0.00000001
            ? ($document->currency_snapshot['rate_provider_url'] ?? null)
            : (abs($rate - (float) ($currency['exchange_rate'] ?? 0)) < 0.00000001 ? ($currency['rate_provider_url'] ?? null) : null);
        $original = $data;
        $hasLockedExpenseAmounts = false;
        $data['currency'] = $base;
        $data['items'] = array_map(fn (array $item) => $this->convertFields($item, $rate), $data['items'] ?? []);
        if ($document && collect($original['items'] ?? [])->contains(fn ($item) => ! empty($item['expense_id']))) {
            $document->loadMissing('items');
            $expenseItems = $document->items->whereNotNull('expense_id')->keyBy('expense_id');
            foreach ($data['items'] as $index => &$item) {
                $linked = $expenseItems->get($item['expense_id'] ?? null);
                if ($linked && round((float) $original['items'][$index]['unit_price'], 2) === round((float) $linked->unit_price / $rate, 2)) {
                    $item['unit_price'] = (float) $linked->unit_price;
                    $hasLockedExpenseAmounts = true;
                }
            }
            unset($item);
        }
        $data = $this->convertFields($data, $rate);
        if (isset($data['payment']['amount'])) {
            $data['payment']['amount'] = $this->amount($data['payment']['amount'], $rate);
            $data['payment']['meta']['received_money'] = [
                'amount' => round((float) $original['payment']['amount'], 2),
                'currency' => $code, 'exchange_rate' => $rate,
                'business_amount' => $data['payment']['amount'], 'business_currency' => $base,
                'document_amount' => round((float) $original['payment']['amount'], 2),
                'document_currency' => $code,
            ];
        }

        $totals = $this->calculator->totals(
            $original['items'] ?? [], (float) ($original['additional_charge'] ?? 0),
            (float) ($original['round_off'] ?? 0), $original['discount_type'] ?? 'fixed',
            (float) ($original['discount_value'] ?? 0), $original['tax_type'] ?? 'fixed',
            (float) ($original['tax_value'] ?? 0),
        );
        $baseTotals = $this->calculator->totals(
            $data['items'], (float) ($data['additional_charge'] ?? 0),
            (float) ($data['round_off'] ?? 0), $data['discount_type'] ?? 'fixed',
            (float) ($data['discount_value'] ?? 0), $data['tax_type'] ?? 'fixed',
            (float) ($data['tax_value'] ?? 0),
        );
        // Reconcile line rounding so the stored grand total equals the quoted total converted once.
        $convertedTotal = $hasLockedExpenseAmounts ? $baseTotals['total'] : $this->amount($totals['total'], $rate);
        if ($totals['total'] > 0 && $convertedTotal <= 0) {
            throw ValidationException::withMessages(['exchange_rate' => 'The converted total is below 0.01 '.$base.'. Increase the amount or adjust the exchange rate.']);
        }
        if (! empty($original['receive_payment']) && isset($data['payment']['amount'])) {
            $received = round((float) $original['payment']['amount'], 2);
            if ($received <= 0 || $received > $totals['total'] || $data['payment']['amount'] <= 0) {
                throw ValidationException::withMessages(['payment.amount' => 'Enter a positive payment within the invoice total that converts to at least 0.01 '.$base.'.']);
            }
            if ($received < $totals['total'] && $data['payment']['amount'] >= $convertedTotal) {
                throw ValidationException::withMessages(['payment.amount' => 'This payment rounds to the full balance. Enter the full invoice amount to settle it.']);
            }
            if ($received === (float) $totals['total']) {
                $data['payment']['amount'] = $convertedTotal;
                $data['payment']['meta']['received_money']['business_amount'] = $convertedTotal;
            }
        }
        $data['round_off'] = round((float) ($data['round_off'] ?? 0) + $convertedTotal - $baseTotals['total'], 2);
        $baseTotals['total'] = $convertedTotal;
        $original['round_off'] ??= 0;
        $data['currency_snapshot'] = [
            'currency' => $code, 'base_currency' => $base, 'rate' => $rate,
            'rate_provider_url' => $code !== $base ? $rateProviderUrl : null,
            'date' => $data['exchange_rate_date'] ?? $document?->currency_snapshot['date'] ?? now(business_timezone())->toDateString(),
            'values' => $this->moneyValues([...$original, ...$totals]),
            'base_values' => $this->moneyValues([...$data, ...$baseTotals]),
            'items' => array_map(fn ($item) => $this->moneyValues($item), $totals['items']),
            'base_items' => array_map(fn ($item) => $this->moneyValues($item), $baseTotals['items']),
        ];
        if ($code !== $base && $currency['reference_rate'] === null && isset($original['exchange_rate'])) {
            $baseReferenceRate = $base === CurrencyService::REFERENCE_CURRENCY ? 1.0
                : (float) ($currencyOptions->firstWhere('value', $base)['reference_rate'] ?? 0);
            $this->currencies->rememberMissingRate($code, $rate, $baseReferenceRate);
        }

        return $data;
    }

    public function amount(mixed $amount, float $rate): float
    {
        $value = round((float) $amount * $rate, 2);
        if (! is_finite($value) || abs($value) > 999999999999.99) {
            throw ValidationException::withMessages(['exchange_rate' => 'The converted amount exceeds the supported limit.']);
        }

        return $value;
    }

    /** Accept only the invoice currency or its ledger currency, using the frozen invoice rate. */
    public function preparePayment(Invoice $invoice, array $data): array
    {
        unset($data['meta']['received_money']);
        if (empty($data['payment_currency'])) {
            return $data;
        }
        if (($data['type'] ?? 'payment') !== 'payment') {
            throw ValidationException::withMessages(['payment_currency' => 'Currency selection is available for invoice payments.']);
        }
        $code = strtoupper(trim($data['payment_currency']));
        $documentCode = $invoice->currency_snapshot['currency'] ?? $invoice->currency;
        if (! in_array($code, [$invoice->currency, $documentCode], true)) {
            throw ValidationException::withMessages(['payment_currency' => 'Select the invoice currency or business currency.']);
        }
        $rate = $code === $invoice->currency ? 1.0 : (float) ($invoice->currency_snapshot['rate'] ?? 0);
        if (! is_finite($rate) || $rate <= 0) {
            throw ValidationException::withMessages(['payment_currency' => 'The invoice conversion rate is unavailable.']);
        }
        $received = round((float) $data['amount'], 2);
        $documentDue = (float) $this->forDisplay($invoice)->due_amount;
        $selectedDue = $code === $invoice->currency ? (float) $invoice->due_amount : $documentDue;
        if ($received <= 0 || $received > $selectedDue) {
            throw ValidationException::withMessages(['amount' => 'Payment amount must be positive and cannot exceed the invoice due amount.']);
        }
        $converted = $this->amount($received, $rate);
        // Settle the ledger remainder using the exact original-currency balance.
        if ($received === $selectedDue) {
            $converted = (float) $invoice->due_amount;
        } elseif ($converted >= (float) $invoice->due_amount) {
            throw ValidationException::withMessages(['amount' => 'This amount rounds to the full balance. Enter the remaining invoice amount to settle it.']);
        }
        if ($converted <= 0 || $converted > (float) $invoice->due_amount) {
            throw ValidationException::withMessages(['amount' => 'Payment amount must be positive and cannot exceed the invoice due amount.']);
        }
        $data['amount'] = $converted;
        $data['meta'] = [
            ...($data['meta'] ?? []),
            'received_money' => [
                'amount' => $received, 'currency' => $code, 'exchange_rate' => $rate,
                'business_amount' => $converted, 'business_currency' => $invoice->currency,
                'document_amount' => $received === $selectedDue ? $documentDue
                    : ($code === $documentCode ? $received : round($received / (float) ($invoice->currency_snapshot['rate'] ?? 1), 2)),
                'document_currency' => $documentCode,
            ],
        ];

        return $data;
    }

    /** A detached display copy, never persisted, for customer documents and draft editing. */
    public function forDisplay(Model $document): Model
    {
        $snapshot = $document->currency_snapshot;
        if (! is_array($snapshot) || empty($snapshot['rate'])) {
            return $document;
        }
        $display = clone $document;
        $rate = (float) $snapshot['rate'];
        $display->currency = $snapshot['currency'];
        $this->projectMoney($display, $rate, $snapshot['values'] ?? [], $snapshot['base_values'] ?? []);
        if ($document->getAttribute('paid_amount') !== null) {
            $balance = $snapshot['payment_balance'] ?? [];
            $validBalance = isset($balance['ledger_paid_amount'], $balance['ledger_total'])
                && abs((float) $balance['ledger_paid_amount'] - (float) $document->paid_amount) < 0.005
                && abs((float) $balance['ledger_total'] - (float) $document->total) < 0.005;
            $display->paid_amount = $validBalance ? $balance['paid_amount'] : round((float) $document->paid_amount / $rate, 2);
            $cancelled = in_array($document->status, ['cancelled', 'void'], true);
            if (! $cancelled && (float) $document->due_amount <= 0 && (float) $document->paid_amount > 0) {
                $display->paid_amount = $display->total;
            }
            $display->due_amount = $cancelled ? 0 : max(0, round((float) $display->total - (float) $display->paid_amount, 2));
        }
        if ($document->relationLoaded('items')) {
            $display->setRelation('items', $document->items->map(function ($item, $index) use ($rate, $snapshot) {
                $copy = clone $item;
                $this->projectMoney($copy, $rate, $snapshot['items'][$index] ?? [], $snapshot['base_items'][$index] ?? []);

                return $copy;
            }));
        }
        if ($document->relationLoaded('payments')) {
            $payments = $document->payments->keyBy('id');
            $display->setRelation('payments', $document->payments->map(function ($payment) use ($rate, $display, $payments) {
                $copy = clone $payment;
                if ($original = $payments->get($payment->original_payment_id)) {
                    $copy->setRelation('originalPayment', $original);
                }
                $copy->amount = $this->paymentDocumentAmount($copy, $display->currency, $rate);
                $copy->currency = $display->currency;

                return $copy;
            }));
        }

        return $display;
    }

    public function displayValues(Model $document): ?array
    {
        if (! $document->currency_snapshot) {
            return null;
        }
        $display = $this->forDisplay($document);
        $values = ['currency' => $display->currency, ...$this->moneyValues($display->getAttributes())];
        foreach (['paid_amount', 'due_amount'] as $field) {
            if ($display->getAttribute($field) !== null) {
                $values[$field] = $display->getAttribute($field);
            }
        }
        if ($display->relationLoaded('items')) {
            $values['items'] = $display->items->map(fn ($item) => ['id' => $item->id, ...$this->moneyValues($item->getAttributes())])->all();
        }
        if ($display->relationLoaded('payments')) {
            $values['payments'] = $display->payments->map(fn ($payment) => [
                'id' => $payment->id, 'amount' => $payment->amount, 'currency' => $display->currency,
            ])->all();
        }

        return $values;
    }

    /** Cache original-currency balances on writes so invoice lists need no payment queries. */
    public function paymentSnapshot(Invoice $invoice, float $paid, float $due): ?array
    {
        $snapshot = $invoice->currency_snapshot;
        if (! $snapshot || ($snapshot['currency'] ?? $invoice->currency) === $invoice->currency) {
            return $snapshot;
        }
        $rate = (float) $snapshot['rate'];
        $total = (float) $this->forDisplay($invoice)->total;
        if ($paid <= 0) {
            $documentPaid = 0;
        } elseif ($due <= 0 && ! in_array($invoice->status, ['cancelled', 'void'], true)) {
            $documentPaid = $total;
        } else {
            $payments = $invoice->payments()->where('status', 'completed')
                ->with('originalPayment:id,amount,meta,direction')
                ->get(['id', 'amount', 'direction', 'meta', 'original_payment_id']);
            $documentPaid = $payments->isEmpty() ? round($paid / $rate, 2)
                : round($payments->sum(fn ($payment) => ($payment->direction === 'debit' ? -1 : 1)
                    * $this->paymentDocumentAmount($payment, $snapshot['currency'], $rate)), 2);
        }
        $snapshot['payment_balance'] = [
            'paid_amount' => max(0, min($total, $documentPaid)),
            'ledger_paid_amount' => $paid, 'ledger_total' => (float) $invoice->total,
        ];

        return $snapshot;
    }

    private function paymentDocumentAmount(PaymentTransaction $payment, string $currency, float $rate): float
    {
        $received = $payment->meta['received_money'] ?? [];
        if (($received['document_currency'] ?? null) === $currency && isset($received['document_amount'])) {
            return round((float) $received['document_amount'], 2);
        }
        if (($received['currency'] ?? null) === $currency && isset($received['amount'])) {
            return round((float) $received['amount'], 2);
        }
        if ($payment->direction === 'debit' && $payment->relationLoaded('originalPayment')
            && $payment->originalPayment && (float) $payment->originalPayment->amount > 0) {
            return round($this->paymentDocumentAmount($payment->originalPayment, $currency, $rate)
                * (float) $payment->amount / (float) $payment->originalPayment->amount, 2);
        }

        return round((float) $payment->amount / $rate, 2);
    }

    private function convertFields(array $data, float $rate): array
    {
        foreach (['unit_price', 'additional_charge', 'round_off'] as $field) {
            if (isset($data[$field])) {
                $data[$field] = $this->amount($data[$field], $rate);
            }
        }
        foreach (['discount', 'tax'] as $field) {
            if (($data[$field.'_type'] ?? 'fixed') === 'fixed' && isset($data[$field.'_value'])) {
                $data[$field.'_value'] = $this->amount($data[$field.'_value'], $rate);
            }
        }

        return $data;
    }

    private function moneyValues(array $values): array
    {
        return array_intersect_key($values, array_flip([
            'unit_price', 'subtotal', 'discount_type', 'discount_value', 'discount', 'discount_amount',
            'tax_type', 'tax_value', 'tax', 'tax_amount', 'service_fee', 'additional_charge', 'round_off', 'total',
        ]));
    }

    private function projectMoney(Model $model, float $rate, array $original, array $base): void
    {
        foreach ($this->moneyValues($model->getAttributes()) as $field => $value) {
            if (str_ends_with($field, '_type') || ($field === 'discount_value' && $model->discount_type === 'percentage')
                || ($field === 'tax_value' && $model->tax_type === 'percentage')) {
                continue;
            }
            $snapshotField = match ($field) {
                'discount' => array_key_exists('discount_amount', $base) ? 'discount_amount' : $field,
                'tax' => array_key_exists('tax_amount', $base) ? 'tax_amount' : $field,
                default => $field,
            };
            $model->setAttribute($field, isset($original[$snapshotField], $base[$snapshotField]) && abs((float) $base[$snapshotField] - (float) $value) < 0.005
                ? $original[$snapshotField] : round((float) $value / $rate, 2));
        }
    }
}
