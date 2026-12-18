<?php

namespace App\Services\Discounts\Data;

use InvalidArgumentException;

final readonly class DiscountContext
{
    /**
     * @param  array<int, array{id: int|string, line_total: float|int|string, shipping_charge?: float|int|string}>  $items
     */
    public function __construct(
        public array $items,
        public string $currency,
    ) {
        foreach ($items as $item) {
            if (! array_key_exists('id', $item) || ! array_key_exists('line_total', $item)) {
                throw new InvalidArgumentException('Discount items require id and line_total values.');
            }
        }
    }

    public function subtotalInMinorUnits(): int
    {
        return array_sum(array_map(
            fn (array $item): int => self::toMinorUnits($item['line_total']),
            $this->items,
        ));
    }

    public function shippingInMinorUnits(): int
    {
        return array_sum(array_map(
            fn (array $item): int => self::toMinorUnits($item['shipping_charge'] ?? 0),
            $this->items,
        ));
    }

    /** @return array<int|string, int> */
    public function allocationBases(): array
    {
        $bases = [];

        foreach ($this->items as $item) {
            $bases[$item['id']] = self::toMinorUnits($item['line_total']);
        }

        return $bases;
    }

    public static function toMinorUnits(float|int|string $amount): int
    {
        return (int) round((float) $amount * 100);
    }
}
