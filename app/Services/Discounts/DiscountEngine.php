<?php

namespace App\Services\Discounts;

use App\Contracts\Discounts\BenefitCalculator;
use App\Services\Discounts\Data\DiscountBenefit;
use App\Services\Discounts\Data\DiscountContext;
use App\Services\Discounts\Data\DiscountResult;
use InvalidArgumentException;

final class DiscountEngine
{
    /** @var array<string, BenefitCalculator> */
    private array $calculators = [];

    /** @param iterable<BenefitCalculator> $calculators */
    public function __construct(iterable $calculators)
    {
        foreach ($calculators as $calculator) {
            $type = $calculator->type();

            if (isset($this->calculators[$type])) {
                throw new InvalidArgumentException("A discount calculator is already registered for [{$type}].");
            }

            $this->calculators[$type] = $calculator;
        }
    }

    public function calculate(DiscountContext $context, DiscountBenefit $benefit): DiscountResult
    {
        $calculator = $this->calculators[$benefit->type] ?? null;

        if (! $calculator) {
            throw new InvalidArgumentException("No discount calculator is registered for [{$benefit->type}].");
        }

        $value = $calculator->calculate($context, $benefit);

        return new DiscountResult(
            itemDiscount: $value->itemDiscount,
            shippingDiscount: $value->shippingDiscount,
            allocations: $this->allocate($value->itemDiscount, $context->allocationBases()),
        );
    }

    /**
     * @param  array<int|string, int>  $bases
     * @return array<int|string, int>
     */
    private function allocate(int $discount, array $bases): array
    {
        $allocations = [];
        $remainingDiscount = $discount;
        $remainingBase = array_sum($bases);

        foreach ($bases as $id => $base) {
            $share = $remainingBase > 0
                ? min($base, (int) round($remainingDiscount * $base / $remainingBase))
                : 0;
            $allocations[$id] = $share;
            $remainingDiscount -= $share;
            $remainingBase -= $base;
        }

        return $allocations;
    }
}
