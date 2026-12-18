<?php

namespace App\Services\Discounts\Data;

final readonly class DiscountBenefit
{
    public function __construct(
        public string $type,
        public float $value = 0,
        public ?float $maximumDiscount = null,
    ) {}
}
