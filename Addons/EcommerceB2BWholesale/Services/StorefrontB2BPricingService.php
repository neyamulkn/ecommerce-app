<?php

namespace Addons\EcommerceB2BWholesale\Services;

use Addons\EcommerceB2BWholesale\Models\B2BCustomerProfile;
use Addons\EcommerceB2BWholesale\Models\B2BPricingRule;
use App\Models\Category;
use App\Models\Customer;
use Illuminate\Http\Request;
use Illuminate\Support\Collection;
use Modules\Ecommerce\Models\EcommerceProduct;

class StorefrontB2BPricingService
{
    public function __construct(private readonly B2BWholesaleSettingsService $settings) {}

    public function forProduct(EcommerceProduct $product, Request $request): array
    {
        return $this->forProducts(collect([$product]), $request, true)[$product->id] ?? [];
    }

    public function forProducts(
        Collection $products,
        Request $request,
        bool $includeDetails = false,
        ?Customer $customer = null,
    ): array {
        if ($products->isEmpty()) {
            return [];
        }

        $profile = $this->customerProfile($request, $customer);
        $bulkRules = $this->bulkRules($profile);
        $categoryParents = $bulkRules->contains('scope_type', 'category')
            ? $this->categoryParents()
            : collect();

        return $products
            ->mapWithKeys(function (EcommerceProduct $product) use (
                $profile,
                $bulkRules,
                $categoryParents,
                $includeDetails,
            ): array {
                $productRule = $this->applicableProductRule($product, $profile);
                $pricing = $productRule
                    ? $this->productPricing($product, $productRule, $includeDetails)
                    : [];

                if ($pricing === []) {
                    $pricing = $this->bulkPricing(
                        $product,
                        $this->applicableBulkRule($product, $bulkRules, $categoryParents),
                        $includeDetails,
                    );
                }
                $access = $this->purchaseAccess($product, $profile);

                if ($pricing === [] && $access['restricted'] === false) {
                    return [];
                }

                return [(string) $product->id => [
                    ...$pricing,
                    'purchase_access' => $access,
                ]];
            })
            ->all();
    }

    private function productPricing(
        EcommerceProduct $product,
        array $productRule,
        bool $includeDetails,
    ): array {
        $pricingMethod = (string) ($productRule['pricing_method'] ?? 'fixed_price');
        $tiers = $this->normalizedProductTiers(
            $productRule['tiers'] ?? [],
            $pricingMethod,
            (float) $product->regular_price,
            $product->sale_price !== null ? (float) $product->sale_price : null,
        );
        $variantTiers = $includeDetails
            ? $this->variantPricing(
                $product,
                $productRule['variant_overrides'] ?? [],
                $productRule['tiers'] ?? [],
                $pricingMethod,
            )
            : [];

        return $this->pricingData(
            $this->audienceLabel($productRule['audience_type'] ?? ''),
            $tiers,
            (string) ($productRule['audience_type'] ?? ''),
            $variantTiers,
            $includeDetails,
            'product_rule',
        );
    }

    private function bulkPricing(
        EcommerceProduct $product,
        ?B2BPricingRule $bulkRule,
        bool $includeDetails,
    ): array {
        if (! $bulkRule) {
            return [];
        }

        return $this->pricingData(
            $bulkRule->audience_type === 'customer_group' ? 'Your group pricing' : 'B2B pricing',
            $this->normalizedBulkTiers(
                $bulkRule,
                (float) $product->regular_price,
                $product->sale_price !== null ? (float) $product->sale_price : null,
            ),
            $bulkRule->audience_type,
            $includeDetails ? $this->bulkVariantPricing($product, $bulkRule) : [],
            $includeDetails,
            'bulk_rule',
            $bulkRule->id,
        );
    }

    private function pricingData(
        string $label,
        Collection $tiers,
        string $audienceType,
        array $variantTiers = [],
        bool $includeDetails = true,
        string $source = 'product_rule',
        ?int $ruleId = null,
    ): array {
        if ($tiers->isEmpty() && $variantTiers === []) {
            return [];
        }

        $pricing = [
            'label' => $label,
            'audience_type' => $audienceType,
            'source' => $source,
            'rule_id' => $ruleId,
            'bulk_from' => $tiers->first(),
        ];

        if ($includeDetails) {
            $pricing['tiers'] = $tiers->values()->all();
            $pricing['variant_tiers'] = $variantTiers;
        }

        return ['b2b_wholesale' => $pricing];
    }

    private function variantPricing(
        EcommerceProduct $product,
        mixed $overrides,
        array $defaultTiers,
        string $pricingMethod,
    ): array {
        if (! is_array($overrides) || ! $product->relationLoaded('variants')) {
            return [];
        }

        $overridesByKey = collect($overrides)
            ->filter(fn (mixed $override): bool => is_array($override))
            ->keyBy(fn (array $override): string => (string) ($override['variant_key'] ?? ''));

        return $product->variants
            ->mapWithKeys(function ($variant) use ($overridesByKey, $defaultTiers, $pricingMethod): array {
                $override = $overridesByKey->get($this->variantKey($variant->combination ?? []));
                if (! is_array($override) && $pricingMethod !== 'percentage_discount') {
                    return [];
                }

                $tiers = $this->normalizedProductTiers(
                    is_array($override) ? ($override['tiers'] ?? []) : $defaultTiers,
                    $pricingMethod,
                    (float) $variant->regular_price,
                    $variant->sale_price !== null ? (float) $variant->sale_price : null,
                );

                return $tiers->isEmpty() ? [] : [(string) $variant->id => $tiers->values()->all()];
            })
            ->all();
    }

    private function applicableProductRule(
        EcommerceProduct $product,
        ?B2BCustomerProfile $profile,
    ): ?array {
        if (! $this->settings->value('pricing.product_specific_enabled', true)) {
            return null;
        }

        $configuration = data_get($product->extensions, 'ecommerce-b2b-wholesale');
        if (! is_array($configuration) || ! ($configuration['enabled'] ?? false)) {
            return null;
        }

        return collect($configuration['rules'] ?? [])
            ->filter(fn (mixed $rule): bool => is_array($rule) && $this->isEligible($rule, $profile))
            ->sortByDesc(fn (array $rule): int => $this->audiencePriority($rule['audience_type'] ?? ''))
            ->first();
    }

    private function applicableBulkRule(
        EcommerceProduct $product,
        Collection $rules,
        Collection $categoryParents,
    ): ?B2BPricingRule {
        if ($rules->isEmpty()) {
            return null;
        }

        $categoryIds = $this->categoryAndAncestorIds($product, $categoryParents);

        return $rules
            ->filter(fn (B2BPricingRule $rule): bool => $rule->scope_type === 'all_products'
                || ($rule->scope_type === 'category'
                    && in_array((int) $rule->category_id, $categoryIds, true)))
            ->sort(function (B2BPricingRule $first, B2BPricingRule $second): int {
                $firstPriority = [
                    $first->audience_type === 'customer_group' ? 2 : 1,
                    $first->scope_type === 'category' ? 2 : 1,
                    (int) $first->id,
                ];
                $secondPriority = [
                    $second->audience_type === 'customer_group' ? 2 : 1,
                    $second->scope_type === 'category' ? 2 : 1,
                    (int) $second->id,
                ];

                return $secondPriority <=> $firstPriority;
            })
            ->first();
    }

    private function bulkRules(?B2BCustomerProfile $profile): Collection
    {
        if (! $profile || ! $this->settings->value('pricing.bulk_rules_enabled', true)) {
            return collect();
        }

        return B2BPricingRule::query()
            ->where('status', 'active')
            ->where(function ($query) use ($profile): void {
                $query->where('audience_type', 'all_b2b');

                if ($profile->customer_group_id) {
                    $query->orWhere(function ($groupQuery) use ($profile): void {
                        $groupQuery->where('audience_type', 'customer_group')
                            ->where('customer_group_id', $profile->customer_group_id);
                    });
                }
            })
            ->get();
    }

    private function purchaseAccess(
        EcommerceProduct $product,
        ?B2BCustomerProfile $profile,
    ): array {
        if (! $this->settings->value('pricing.allow_purchase_restrictions', true)) {
            return ['restricted' => false, 'can_purchase' => true];
        }

        $configuration = data_get($product->extensions, 'ecommerce-b2b-wholesale');
        if (! is_array($configuration) || ! ($configuration['enabled'] ?? false)) {
            return ['restricted' => false, 'can_purchase' => true];
        }

        $restrictedRules = collect($configuration['rules'] ?? [])
            ->filter(fn (mixed $rule): bool => is_array($rule) && ($rule['restrict_purchase'] ?? false));

        if ($restrictedRules->isEmpty()) {
            return ['restricted' => false, 'can_purchase' => true];
        }

        $canPurchase = $restrictedRules
            ->contains(fn (array $rule): bool => $this->isEligible($rule, $profile));

        return [
            'restricted' => true,
            'can_purchase' => $canPurchase,
            'message' => $canPurchase
                ? null
                : 'This product is available to selected business customers.',
            'application_url' => $this->settings->value('applications.enabled', true)
                ? '/wholesale/apply'
                : null,
        ];
    }

    private function customerProfile(Request $request, ?Customer $customer = null): ?B2BCustomerProfile
    {
        if (! $customer) {
            $user = $request->user('sanctum') ?? $request->user();
            $customer = $user?->customer;
        }

        if (! $customer instanceof Customer) {
            return null;
        }

        return B2BCustomerProfile::query()
            ->where('customer_id', $customer->id)
            ->where('status', 'active')
            ->first();
    }

    private function isEligible(array $rule, ?B2BCustomerProfile $profile): bool
    {
        return match ($rule['audience_type'] ?? '') {
            'everyone' => true,
            'approved_b2b' => $profile !== null,
            'customer_group' => $profile !== null
                && (int) $profile->customer_group_id === (int) ($rule['audience_id'] ?? 0),
            'customer' => $profile !== null
                && (int) $profile->id === (int) ($rule['audience_id'] ?? 0),
            default => false,
        };
    }

    private function audiencePriority(string $audienceType): int
    {
        return match ($audienceType) {
            'customer' => 400,
            'customer_group' => 300,
            'approved_b2b' => 200,
            'everyone' => 100,
            default => 0,
        };
    }

    private function audienceLabel(string $audienceType): string
    {
        return match ($audienceType) {
            'customer' => 'Your business pricing',
            'customer_group' => 'Your group pricing',
            'approved_b2b' => 'B2B pricing',
            default => 'Bulk pricing',
        };
    }

    private function normalizedProductTiers(
        array $tiers,
        string $pricingMethod = 'fixed_price',
        float $regularPrice = 0,
        ?float $salePrice = null,
    ): Collection {
        $currentPrice = $this->sellingPrice($regularPrice, $salePrice);

        return collect($tiers)
            ->filter(fn (mixed $tier): bool => is_array($tier)
                && (int) ($tier['minimum_quantity'] ?? 0) > 0
                && is_numeric(
                    $pricingMethod === 'percentage_discount'
                        ? ($tier['discount_percentage'] ?? null)
                        : ($tier['unit_price'] ?? null),
                ))
            ->map(function (array $tier) use ($pricingMethod, $regularPrice, $currentPrice): array {
                $unitPrice = $pricingMethod === 'percentage_discount'
                    ? $regularPrice * (1 - ((float) $tier['discount_percentage'] / 100))
                    : (float) $tier['unit_price'];

                if ($pricingMethod === 'percentage_discount') {
                    $unitPrice = min($unitPrice, $currentPrice);
                }

                return [
                    'minimum_quantity' => (int) $tier['minimum_quantity'],
                    'unit_price' => number_format(max(0, $unitPrice), 2, '.', ''),
                ];
            })
            ->filter(fn (array $tier): bool => (float) $tier['unit_price'] < $currentPrice)
            ->sortBy('minimum_quantity')
            ->unique('minimum_quantity');
    }

    private function normalizedBulkTiers(
        B2BPricingRule $rule,
        float $regularPrice,
        ?float $salePrice = null,
    ): Collection {
        $currentPrice = $this->sellingPrice($regularPrice, $salePrice);

        return collect($rule->tiers ?? [])
            ->filter(fn (mixed $tier): bool => is_array($tier)
                && (int) ($tier['minimum_quantity'] ?? 0) > 0
                && is_numeric($tier['adjustment_value'] ?? null))
            ->map(function (array $tier) use ($rule, $regularPrice, $currentPrice): array {
                $adjustment = (float) $tier['adjustment_value'];
                $unitPrice = $rule->adjustment_type === 'percentage'
                    ? $regularPrice * (1 - ($adjustment / 100))
                    : $regularPrice - $adjustment;
                $unitPrice = min($unitPrice, $currentPrice);

                return [
                    'minimum_quantity' => (int) $tier['minimum_quantity'],
                    'unit_price' => number_format(max(0, $unitPrice), 2, '.', ''),
                ];
            })
            ->filter(fn (array $tier): bool => (float) $tier['unit_price'] < $currentPrice)
            ->sortBy('minimum_quantity')
            ->unique('minimum_quantity');
    }

    private function bulkVariantPricing(
        EcommerceProduct $product,
        B2BPricingRule $rule,
    ): array {
        if (! $product->relationLoaded('variants')) {
            return [];
        }

        return $product->variants
            ->mapWithKeys(function ($variant) use ($rule): array {
                $tiers = $this->normalizedBulkTiers(
                    $rule,
                    (float) $variant->regular_price,
                    $variant->sale_price !== null ? (float) $variant->sale_price : null,
                );

                return $tiers->isEmpty() ? [] : [(string) $variant->id => $tiers->values()->all()];
            })
            ->all();
    }

    private function variantKey(array $combination): string
    {
        return collect($combination)
            ->map(fn (array $item): string => sprintf(
                '%s:%s',
                $item['attributeId'] ?? '',
                mb_strtolower((string) data_get($item, 'value.id', data_get($item, 'value.name', ''))),
            ))
            ->implode('|');
    }

    private function sellingPrice(float $regularPrice, ?float $salePrice): float
    {
        return $salePrice !== null && $salePrice > 0 && $salePrice < $regularPrice
            ? $salePrice
            : $regularPrice;
    }

    private function categoryParents(): Collection
    {
        return Category::query()
            ->where('module_key', 'ecommerce')
            ->where('status', true)
            ->pluck('parent_id', 'id');
    }

    private function categoryAndAncestorIds(
        EcommerceProduct $product,
        Collection $parents,
    ): array {
        $primaryCategory = $product->categories
            ->first(fn (Category $category): bool => (bool) $category->pivot?->is_primary)
            ?? $product->categories->first();

        if (! $primaryCategory) {
            return [];
        }

        $ids = [];
        $categoryId = (int) $primaryCategory->id;

        while ($categoryId > 0 && ! in_array($categoryId, $ids, true)) {
            $ids[] = $categoryId;
            $categoryId = (int) ($parents->get($categoryId) ?? 0);
        }

        return $ids;
    }
}
