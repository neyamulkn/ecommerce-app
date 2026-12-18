<?php

namespace App\Services\Discounts\Data;

final readonly class DiscountValue
{
    public function __construct(
        public int $itemDiscount,
        public int $shippingDiscount = 0,
    ) {}

    public function total(): int
    {
        return $this->itemDiscount + $this->shippingDiscount;
    }
}
