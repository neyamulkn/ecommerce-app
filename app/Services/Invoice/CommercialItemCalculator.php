<?php

namespace App\Services\Invoice;

class CommercialItemCalculator
{
    public function calculate(array $item): array
    {
        $quantity = max(0, (float) ($item['quantity'] ?? 0));
        $unitPrice = max(0, (float) ($item['unit_price'] ?? 0));
        $subtotal = round($quantity * $unitPrice, 2);
        $discountType = ($item['discount_type'] ?? 'fixed') === 'percentage' ? 'percentage' : 'fixed';
        $discountValue = max(0, (float) ($item['discount_value'] ?? 0));
        $discountAmount = $discountType === 'percentage'
            ? round($subtotal * min($discountValue, 100) / 100, 2)
            : round(min($discountValue, $subtotal), 2);
        $taxable = max(0, $subtotal - $discountAmount);
        $taxType = ($item['tax_type'] ?? 'percentage') === 'fixed' ? 'fixed' : 'percentage';
        $taxValue = max(0, (float) ($item['tax_value'] ?? 0));
        $taxAmount = $taxType === 'percentage'
            ? round($taxable * $taxValue / 100, 2)
            : round($taxValue, 2);

        return [
            ...$item,
            'quantity' => $quantity,
            'unit_price' => $unitPrice,
            'unit' => trim((string) ($item['unit'] ?? 'Item')) ?: 'Item',
            'discount_type' => $discountType,
            'discount_value' => $discountValue,
            'discount_amount' => $discountAmount,
            'tax_type' => $taxType,
            'tax_value' => $taxValue,
            'tax_amount' => $taxAmount,
            'subtotal' => $subtotal,
            'total' => round($taxable + $taxAmount, 2),
        ];
    }

    /**
     * @param  array<int, array<string, mixed>>  $items
     * @return array<string, string>
     */
    public function discountValidationErrors(array $items): array
    {
        $errors = [];

        foreach (array_values($items) as $index => $item) {
            $quantity = max(0, (float) ($item['quantity'] ?? 0));
            $unitPrice = max(0, (float) ($item['unit_price'] ?? 0));
            $subtotal = round($quantity * $unitPrice, 2);
            $type = ($item['discount_type'] ?? 'fixed') === 'percentage' ? 'percentage' : 'fixed';
            $value = max(0, (float) ($item['discount_value'] ?? 0));

            if ($type === 'percentage' && $value > 100) {
                $errors["items.{$index}.discount_value"] = 'Discount percentage cannot exceed 100%.';
            } elseif ($type === 'fixed' && $value > $subtotal) {
                $errors["items.{$index}.discount_value"] = 'Discount cannot exceed the item amount.';
            }
        }

        return $errors;
    }

    public function totals(
        array $items,
        float $additionalCharge = 0,
        float $roundOff = 0,
        string $discountType = 'fixed',
        float $discountValue = 0,
        string $taxType = 'fixed',
        float $taxValue = 0,
    ): array {
        $items = array_map(fn (array $item): array => $this->calculate($item), $items);
        $subtotal = round(array_sum(array_column($items, 'subtotal')), 2);
        $discount = round(array_sum(array_column($items, 'discount_amount')), 2);
        $tax = round(array_sum(array_column($items, 'tax_amount')), 2);
        $additionalCharge = max(0, round($additionalCharge, 2));
        $lineTotal = round($subtotal - $discount + $tax, 2);
        $extraDiscount = $discountType === 'percentage'
            ? round($lineTotal * min(max(0, $discountValue), 100) / 100, 2)
            : round(min(max(0, $discountValue), $lineTotal), 2);
        $afterDiscount = max(0, $lineTotal - $extraDiscount);
        $extraTax = $taxType === 'percentage'
            ? round($afterDiscount * max(0, $taxValue) / 100, 2)
            : round(max(0, $taxValue), 2);

        return [
            'items' => $items,
            'subtotal' => $subtotal,
            'line_discount' => $discount,
            'line_tax' => $tax,
            'line_total' => $lineTotal,
            'extra_discount' => $extraDiscount,
            'extra_tax' => $extraTax,
            'discount' => round($discount + $extraDiscount, 2),
            'tax' => round($tax + $extraTax, 2),
            'additional_charge' => $additionalCharge,
            'total' => max(0, round($afterDiscount + $extraTax + $additionalCharge + $roundOff, 2)),
        ];
    }
}
