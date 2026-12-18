<?php

namespace App\Services\Invoice;

class InvoiceTotalsCalculator
{
    public function __construct(private readonly CommercialItemCalculator $items) {}

    /**
     * @param  array<int, array{quantity: float|string, unit_price: float|string}>  $items
     * @return array{subtotal: float, discount_amount: float, tax_amount: float, total: float, items: array<int, array<string, mixed>>}
     */
    public function calculate(
        array $items,
        string $discountType,
        float $discountValue,
        string $taxType,
        float $taxValue,
        float $additionalCharge = 0,
        float $roundOff = 0,
    ): array {
        $totals = $this->items->totals(
            $items,
            $additionalCharge,
            discountType: $discountType,
            discountValue: $discountValue,
            taxType: $taxType,
            taxValue: $taxValue,
            roundOff: $roundOff,
        );

        return [
            'subtotal' => $totals['subtotal'],
            'discount_amount' => $totals['discount'],
            'tax_amount' => $totals['tax'],
            'total' => $totals['total'],
            'items' => $totals['items'],
        ];
    }
}
