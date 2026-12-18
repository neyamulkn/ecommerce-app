<?php

namespace App\Services\Discounts\Data;

final readonly class DiscountResult
{
    /** @param array<int|string, int> $allocations */
    public function __construct(
        public int $itemDiscount,
        public int $shippingDiscount,
        public array $allocations,
    ) {}

    public function hasBenefit(): bool
    {
        return $this->itemDiscount > 0 || $this->shippingDiscount > 0;
    }

    /**
     * @return array{discount_total: float, shipping_discount: float, allocations: array<int|string, float>}
     */
    public function toArray(): array
    {
        return [
            'discount_total' => $this->itemDiscount / 100,
            'shipping_discount' => $this->shippingDiscount / 100,
            'allocations' => array_map(
                fn (int $amount): float => $amount / 100,
                $this->allocations,
            ),
        ];
    }
}
