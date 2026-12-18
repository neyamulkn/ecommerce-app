<?php

namespace Modules\MultiVendor\Services;

use Closure;
use InvalidArgumentException;
use Modules\MultiVendor\Models\SellerCommissionRule;

class SellerCommissionRegistry
{
    /** @var array<string, array{priority:int, matches:Closure}> */
    private array $scopes = [];

    /** @var array<string, Closure> */
    private array $calculators = [];

    public function __construct()
    {
        $this->registerScope('seller_category', 500, fn (SellerCommissionRule $rule, array $context): bool => (int) $rule->seller_id === $context['seller_id']
            && $rule->category_id !== null
            && in_array((int) $rule->category_id, $context['category_ids'], true));
        $this->registerScope('seller', 400, fn (SellerCommissionRule $rule, array $context): bool => (int) $rule->seller_id === $context['seller_id'] && $rule->category_id === null);
        $this->registerScope('category', 300, fn (SellerCommissionRule $rule, array $context): bool => $rule->seller_id === null
            && $rule->category_id !== null
            && in_array((int) $rule->category_id, $context['category_ids'], true));
        $this->registerScope('global_price_band', 200, fn (SellerCommissionRule $rule): bool => $rule->seller_id === null && $rule->category_id === null);
        $this->registerScope('global_default', 100, fn (SellerCommissionRule $rule): bool => $rule->seller_id === null && $rule->category_id === null);

        $this->registerCalculator('percentage', fn (float $amount, int $quantity, ?float $rate): float => $amount * max(0, (float) $rate) / 100);
        $this->registerCalculator('fixed_per_item', fn (float $amount, int $quantity, ?float $rate, ?float $fixed): float => max(0, (float) $fixed) * max(1, $quantity));
        $this->registerCalculator('percentage_plus_fixed', fn (float $amount, int $quantity, ?float $rate, ?float $fixed): float => ($amount * max(0, (float) $rate) / 100) + (max(0, (float) $fixed) * max(1, $quantity)));
    }

    public function registerScope(string $key, int $priority, Closure $matches): void
    {
        $this->scopes[$key] = compact('priority', 'matches');
        uasort($this->scopes, fn (array $left, array $right): int => $right['priority'] <=> $left['priority']);
    }

    public function registerCalculator(string $key, Closure $calculator): void
    {
        $this->calculators[$key] = $calculator;
    }

    /** @return array<int, string> */
    public function scopeKeys(): array
    {
        return array_keys($this->scopes);
    }

    public function matches(string $scope, SellerCommissionRule $rule, array $context): bool
    {
        return isset($this->scopes[$scope])
            && (bool) ($this->scopes[$scope]['matches'])($rule, $context);
    }

    public function calculate(
        string $type,
        float $amount,
        int $quantity,
        ?float $percentageRate,
        ?float $fixedAmount,
    ): float {
        if (! isset($this->calculators[$type])) {
            throw new InvalidArgumentException("Unsupported seller commission calculation type [{$type}].");
        }

        return round(($this->calculators[$type])(
            max(0, $amount),
            max(1, $quantity),
            $percentageRate,
            $fixedAmount,
        ), 2);
    }
}
