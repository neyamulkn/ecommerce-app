<?php

namespace App\Contracts\Discounts;

use App\Services\Discounts\Data\DiscountBenefit;
use App\Services\Discounts\Data\DiscountContext;
use App\Services\Discounts\Data\DiscountValue;

interface BenefitCalculator
{
    public const TAG = 'discount.benefit-calculators';

    public function type(): string;

    public function calculate(DiscountContext $context, DiscountBenefit $benefit): DiscountValue;
}
