<?php

namespace Modules\MultiVendor\Services;

use Illuminate\Database\Eloquent\Collection as EloquentCollection;
use Illuminate\Support\Collection;
use Modules\Ecommerce\Models\EcommerceOrderItem;
use Modules\MultiVendor\Contracts\SellerCommissionBenefitResolver;
use Modules\MultiVendor\Data\SellerCommissionBenefit;
use Modules\MultiVendor\Models\SellerCommissionPriceBand;
use Modules\MultiVendor\Models\SellerCommissionRule;

class SellerCommissionService
{
    public function __construct(
        private readonly SellerPortalSettings $settings,
        private readonly SellerCommissionRegistry $registry,
        private readonly SellerCommissionBenefitResolver $benefits,
    ) {}

    /** @return array<int, array<string, mixed>> */
    public function snapshots(Collection $items): array
    {
        if ($items->isEmpty()) {
            return [];
        }

        $items = new EloquentCollection($items->all());
        $items->loadMissing('product.categories:id');
        $sellerIds = $items->pluck('product.seller_id')->filter()->map(fn ($id): int => (int) $id)->unique()->values();
        if ($sellerIds->isEmpty()) {
            return [];
        }

        $categoryIds = $items
            ->flatMap(fn (EcommerceOrderItem $item) => $item->product?->categories?->pluck('id') ?? [])
            ->map(fn ($id): int => (int) $id)
            ->unique()
            ->values();
        $rules = $this->activeRules($sellerIds, $categoryIds);
        $benefits = $this->benefits->forSellers($sellerIds);
        $commissionEnabled = $this->settings->commissionEnabled();
        $snapshots = [];

        foreach ($items as $item) {
            $sellerId = (int) ($item->product?->seller_id ?? 0);
            if ($sellerId === 0) {
                continue;
            }

            $quantity = max(1, (int) $item->quantity);
            $commissionableAmount = max(0, round((float) $item->line_total, 2));
            $context = [
                'seller_id' => $sellerId,
                'category_ids' => $item->product->categories->pluck('id')->map(fn ($id): int => (int) $id)->all(),
                'unit_price' => round($commissionableAmount / $quantity, 2),
            ];
            $resolved = $commissionEnabled
                ? $this->resolveRule($rules, $context)
                : $this->disabledRule();
            $baseCommission = $commissionEnabled
                ? min($commissionableAmount, $this->registry->calculate(
                    $resolved['calculation_type'],
                    $commissionableAmount,
                    $quantity,
                    $resolved['percentage_rate'],
                    $resolved['fixed_amount'],
                ))
                : 0.0;
            $benefit = $benefits->get($sellerId, SellerCommissionBenefit::normal());
            $final = $this->applyBenefit($benefit, $baseCommission, $commissionableAmount);

            $snapshots[(int) $item->id] = [
                'seller_id' => $sellerId,
                'rule_id' => $resolved['rule']?->id,
                'scope' => $resolved['scope'],
                'calculation_type' => $resolved['calculation_type'],
                'commissionable_amount' => $commissionableAmount,
                'base_rate' => $resolved['percentage_rate'],
                'base_fixed' => $resolved['fixed_amount'],
                'base_commission' => $baseCommission,
                'benefit_source_type' => $benefit->sourceType,
                'benefit_source_id' => $benefit->sourceId,
                'benefit_behavior' => $benefit->behavior,
                'benefit_value' => $benefit->value,
                'benefit_adjustment' => round($baseCommission - $final['commission'], 2),
                'final_rate' => $final['rate'],
                'commission' => $final['commission'],
                'seller_discount' => 0.0,
                'platform_discount' => 0.0,
                'net' => round($commissionableAmount - $final['commission'], 2),
                'meta' => array_filter([
                    'price_band_id' => $resolved['band']?->id,
                    'unit_price' => $context['unit_price'],
                ], fn ($value): bool => $value !== null),
            ];
        }

        return $snapshots;
    }

    private function activeRules(Collection $sellerIds, Collection $categoryIds): Collection
    {
        $now = now();

        return SellerCommissionRule::query()
            ->select([
                'id', 'scope', 'seller_id', 'category_id', 'calculation_type',
                'percentage_rate', 'fixed_amount', 'configuration', 'starts_at', 'ends_at',
            ])
            ->with(['priceBands:id,commission_rule_id,minimum_amount,maximum_amount,calculation_type,percentage_rate,fixed_amount'])
            ->where('is_active', true)
            ->whereIn('scope', $this->registry->scopeKeys())
            ->where(fn ($query) => $query->whereNull('starts_at')->orWhere('starts_at', '<=', $now))
            ->where(fn ($query) => $query->whereNull('ends_at')->orWhere('ends_at', '>', $now))
            ->where(function ($query) use ($sellerIds, $categoryIds): void {
                $query->whereIn('seller_id', $sellerIds)
                    ->orWhereIn('category_id', $categoryIds)
                    ->orWhere(function ($global): void {
                        $global->whereNull('seller_id')->whereNull('category_id');
                    });
            })
            ->orderByDesc('starts_at')
            ->orderByDesc('id')
            ->get();
    }

    /** @return array{rule:?SellerCommissionRule,band:?SellerCommissionPriceBand,scope:string,calculation_type:string,percentage_rate:?float,fixed_amount:?float} */
    private function resolveRule(Collection $rules, array $context): array
    {
        foreach ($this->registry->scopeKeys() as $scope) {
            $rule = $rules->first(fn (SellerCommissionRule $candidate): bool => $candidate->scope === $scope && $this->registry->matches($scope, $candidate, $context));
            if (! $rule) {
                continue;
            }

            if ($scope === 'global_price_band') {
                $band = $rule->priceBands->first(fn (SellerCommissionPriceBand $candidate): bool => (float) $candidate->minimum_amount <= $context['unit_price']
                    && ($candidate->maximum_amount === null || $context['unit_price'] < (float) $candidate->maximum_amount));
                if (! $band) {
                    continue;
                }

                return [
                    'rule' => $rule,
                    'band' => $band,
                    'scope' => $scope,
                    'calculation_type' => $band->calculation_type,
                    'percentage_rate' => $band->percentage_rate !== null ? (float) $band->percentage_rate : null,
                    'fixed_amount' => $band->fixed_amount !== null ? (float) $band->fixed_amount : null,
                ];
            }

            return [
                'rule' => $rule,
                'band' => null,
                'scope' => $scope,
                'calculation_type' => (string) $rule->calculation_type,
                'percentage_rate' => $rule->percentage_rate !== null ? (float) $rule->percentage_rate : null,
                'fixed_amount' => $rule->fixed_amount !== null ? (float) $rule->fixed_amount : null,
            ];
        }

        $settings = $this->settings->all();

        return [
            'rule' => null,
            'band' => null,
            'scope' => 'global_default',
            'calculation_type' => $settings['default_commission_type'] === 'fixed'
                ? 'fixed_per_item'
                : 'percentage',
            'percentage_rate' => $settings['default_commission_type'] === 'percentage'
                ? (float) $settings['default_commission_value']
                : null,
            'fixed_amount' => $settings['default_commission_type'] === 'fixed'
                ? (float) $settings['default_commission_value']
                : null,
        ];
    }

    private function disabledRule(): array
    {
        return [
            'rule' => null,
            'band' => null,
            'scope' => 'commission_disabled',
            'calculation_type' => 'percentage',
            'percentage_rate' => 0.0,
            'fixed_amount' => null,
        ];
    }

    /** @return array{commission:float,rate:?float} */
    private function applyBenefit(SellerCommissionBenefit $benefit, float $base, float $amount): array
    {
        $value = max(0, (float) ($benefit->value ?? 0));
        [$commission, $rate] = match ($benefit->behavior) {
            'free' => [0.0, 0.0],
            'override' => [$amount * min(100, $value) / 100, min(100, $value)],
            'discount' => [$base * (1 - min(100, $value) / 100), null],
            default => [$base, null],
        };

        return [
            'commission' => min($amount, round(max(0, $commission), 2)),
            'rate' => $rate,
        ];
    }
}
