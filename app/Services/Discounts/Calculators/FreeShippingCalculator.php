<?php

namespace App\Services\Discounts\Calculators;

use App\Contracts\Discounts\BenefitCalculator;
use App\Services\Discounts\Data\DiscountBenefit;
use App\Services\Discounts\Data\DiscountContext;
use App\Services\Discounts\Data\DiscountValue;

final class FreeShippingCalculator implements BenefitCalculator
{
    public function type(): string
    {
        return 'free_shipping';
    }

    public function calculate(DiscountContext $context, DiscountBenefit $benefit): DiscountValue
    {
        return new DiscountValue(0, $context->shippingInMinorUnits());
    }
}
