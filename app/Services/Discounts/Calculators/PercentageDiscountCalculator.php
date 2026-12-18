<?php

namespace App\Services\Discounts\Calculators;

use App\Contracts\Discounts\BenefitCalculator;
use App\Services\Discounts\Data\DiscountBenefit;
use App\Services\Discounts\Data\DiscountContext;
use App\Services\Discounts\Data\DiscountValue;

final class PercentageDiscountCalculator implements BenefitCalculator
{
    public function type(): string
    {
        return 'percentage';
    }

    public function calculate(DiscountContext $context, DiscountBenefit $benefit): DiscountValue
    {
        $subtotal = $context->subtotalInMinorUnits();
        $discount = min($subtotal, (int) round($subtotal * $benefit->value / 100));

        if ($benefit->maximumDiscount !== null) {
            $discount = min($discount, DiscountContext::toMinorUnits($benefit->maximumDiscount));
        }

        return new DiscountValue($discount);
    }
}
