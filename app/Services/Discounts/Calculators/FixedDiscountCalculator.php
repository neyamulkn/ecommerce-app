<?php

namespace App\Services\Discounts\Calculators;

use App\Contracts\Discounts\BenefitCalculator;
use App\Services\Discounts\Data\DiscountBenefit;
use App\Services\Discounts\Data\DiscountContext;
use App\Services\Discounts\Data\DiscountValue;

final class FixedDiscountCalculator implements BenefitCalculator
{
    public function type(): string
    {
        return 'fixed';
    }

    public function calculate(DiscountContext $context, DiscountBenefit $benefit): DiscountValue
    {
        return new DiscountValue(min(
            $context->subtotalInMinorUnits(),
            DiscountContext::toMinorUnits($benefit->value),
        ));
    }
}
