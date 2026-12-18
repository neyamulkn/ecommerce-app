<?php

namespace Addons\EcommerceB2BWholesale\Services;

use Addons\EcommerceB2BWholesale\Models\B2BCustomerGroup;
use Addons\EcommerceB2BWholesale\Models\B2BCustomerProfile;
use Illuminate\Validation\Validator;

class ProductPricingValidationService
{
    private const AUDIENCES = ['everyone', 'approved_b2b', 'customer_group', 'customer'];

    public function validate(Validator $validator, array $product): void
    {
        $settings = data_get($product, 'extensions.ecommerce-b2b-wholesale');
        if (! is_array($settings) || ! ($settings['enabled'] ?? false)) {
            return;
        }

        $rules = $settings['rules'] ?? [];
        if (! is_array($rules) || $rules === []) {
            $validator->errors()->add(
                'extensions.ecommerce-b2b-wholesale.rules',
                'Add at least one B2B pricing rule.',
            );

            return;
        }

        if (count($rules) > 50) {
            $validator->errors()->add(
                'extensions.ecommerce-b2b-wholesale.rules',
                'A product can have up to 50 B2B pricing rules.',
            );
        }

        $variants = collect($product['variants'] ?? [])->keyBy(fn (array $variant): string => $this->variantKey($variant['combination'] ?? [])
        );

        foreach ($rules as $ruleIndex => $rule) {
            if (! is_array($rule)) {
                $validator->errors()->add($this->rulePath($ruleIndex), 'Invalid pricing rule.');

                continue;
            }

            $audience = (string) ($rule['audience_type'] ?? '');
            $pricingMethod = (string) ($rule['pricing_method'] ?? 'fixed_price');
            if (! in_array($audience, self::AUDIENCES, true)) {
                $validator->errors()->add(
                    $this->rulePath($ruleIndex, 'audience_type'),
                    'Select who can use this pricing rule.',
                );
            }
            if (! in_array($pricingMethod, ['fixed_price', 'percentage_discount'], true)) {
                $validator->errors()->add(
                    $this->rulePath($ruleIndex, 'pricing_method'),
                    'Select a valid price method.',
                );
            }

            $this->validateAudience($validator, $rule, $ruleIndex, $audience);
            $publicPriceLimit = $audience === 'everyone' && $pricingMethod === 'fixed_price'
                ? $this->publicPriceLimit(
                    $product,
                    $variants,
                    collect($rule['variant_overrides'] ?? [])->pluck('variant_key')->all(),
                )
                : null;
            $this->validateTiers(
                $validator,
                $rule['tiers'] ?? [],
                $this->rulePath($ruleIndex, 'tiers'),
                $pricingMethod,
                $publicPriceLimit,
            );
            $this->validateVariantOverrides(
                $validator,
                $rule['variant_overrides'] ?? [],
                $ruleIndex,
                $variants,
                $audience === 'everyone',
                $pricingMethod,
            );
        }
    }

    private function validateAudience(
        Validator $validator,
        array $rule,
        int $ruleIndex,
        string $audience,
    ): void {
        if (! in_array($audience, ['customer_group', 'customer'], true)) {
            return;
        }

        $audienceId = $rule['audience_id'] ?? null;
        $model = $audience === 'customer_group' ? B2BCustomerGroup::class : B2BCustomerProfile::class;
        if (! is_numeric($audienceId) || ! $model::query()->whereKey((int) $audienceId)->exists()) {
            $validator->errors()->add(
                $this->rulePath($ruleIndex, 'audience_id'),
                $audience === 'customer_group'
                    ? 'Select a valid B2B customer group.'
                    : 'Select a valid B2B customer.',
            );
        }
    }

    private function validateVariantOverrides(
        Validator $validator,
        mixed $overrides,
        int $ruleIndex,
        $variants,
        bool $isPublicPricing,
        string $pricingMethod,
    ): void {
        if (! is_array($overrides)) {
            $validator->errors()->add(
                $this->rulePath($ruleIndex, 'variant_overrides'),
                'Variant price overrides must be a list.',
            );

            return;
        }

        $usedKeys = [];
        foreach ($overrides as $overrideIndex => $override) {
            $path = $this->rulePath($ruleIndex, "variant_overrides.{$overrideIndex}");
            $variantKey = (string) ($override['variant_key'] ?? '');
            if ($variantKey === '' || ! $variants->has($variantKey)) {
                $validator->errors()->add("{$path}.variant_key", 'Select a valid product variant.');

                continue;
            }

            if (in_array($variantKey, $usedKeys, true)) {
                $validator->errors()->add("{$path}.variant_key", 'Each variant can be overridden once.');
            }
            $usedKeys[] = $variantKey;

            $this->validateTiers(
                $validator,
                $override['tiers'] ?? [],
                "{$path}.tiers",
                $pricingMethod,
                $isPublicPricing && $pricingMethod === 'fixed_price'
                    ? $this->sellingPrice($variants->get($variantKey))
                    : null,
            );
        }
    }

    private function validateTiers(
        Validator $validator,
        mixed $tiers,
        string $path,
        string $pricingMethod,
        ?float $maximumPublicPrice,
    ): void {
        if (! is_array($tiers) || $tiers === []) {
            $validator->errors()->add($path, 'Add at least one quantity price.');

            return;
        }

        if (count($tiers) > 50) {
            $validator->errors()->add($path, 'A pricing rule can have up to 50 quantity prices.');
        }

        $quantities = [];
        $validTiers = [];
        foreach ($tiers as $tierIndex => $tier) {
            $tierPath = "{$path}.{$tierIndex}";
            $quantity = $tier['minimum_quantity'] ?? null;
            $value = $pricingMethod === 'percentage_discount'
                ? ($tier['discount_percentage'] ?? null)
                : ($tier['unit_price'] ?? null);

            if (filter_var($quantity, FILTER_VALIDATE_INT) === false || (int) $quantity < 1) {
                $validator->errors()->add("{$tierPath}.minimum_quantity", 'Enter a quantity of 1 or more.');
            }
            if (! is_numeric($value) || (float) $value < 0) {
                $validator->errors()->add(
                    $pricingMethod === 'percentage_discount'
                        ? "{$tierPath}.discount_percentage"
                        : "{$tierPath}.unit_price",
                    $pricingMethod === 'percentage_discount'
                        ? 'Enter a valid discount percentage.'
                        : 'Enter a valid price per item.',
                );
            }
            if ($pricingMethod === 'percentage_discount' && is_numeric($value)
                && ((float) $value <= 0 || (float) $value > 100)) {
                $validator->errors()->add(
                    "{$tierPath}.discount_percentage",
                    'Discount must be greater than 0% and no more than 100%.',
                );
            }
            if (is_numeric($quantity) && in_array((int) $quantity, $quantities, true)) {
                $validator->errors()->add("{$tierPath}.minimum_quantity", 'Each quantity must be different.');
            }

            if (is_numeric($quantity) && is_numeric($value)) {
                $quantities[] = (int) $quantity;
                $validTiers[] = ['index' => $tierIndex, 'quantity' => (int) $quantity, 'value' => (float) $value];
            }
        }

        $orderedTiers = collect($validTiers)->sortBy('quantity')->values();
        foreach ($orderedTiers as $index => $tier) {
            $previous = $orderedTiers->get($index - 1);
            $invalidProgression = $previous && ($pricingMethod === 'percentage_discount'
                ? $tier['value'] < $previous['value']
                : $tier['value'] > $previous['value']);
            if ($invalidProgression) {
                $validator->errors()->add(
                    $pricingMethod === 'percentage_discount'
                        ? "{$path}.{$tier['index']}.discount_percentage"
                        : "{$path}.{$tier['index']}.unit_price",
                    $pricingMethod === 'percentage_discount'
                        ? 'A higher quantity cannot have a smaller discount.'
                        : 'A higher quantity cannot have a higher price per item.',
                );
            }
            if ($maximumPublicPrice !== null && $tier['value'] > $maximumPublicPrice) {
                $validator->errors()->add(
                    "{$path}.{$tier['index']}.unit_price",
                    'Public bulk price cannot be higher than the current selling price.',
                );
            }
        }
    }

    private function sellingPrice(array $priceSource): float
    {
        $regularPrice = (float) ($priceSource['regular_price'] ?? 0);
        $salePrice = $priceSource['sale_price'] ?? null;

        return is_numeric($salePrice) && (float) $salePrice < $regularPrice
            ? (float) $salePrice
            : $regularPrice;
    }

    private function publicPriceLimit(array $product, $variants, array $overriddenVariantKeys): ?float
    {
        if ($variants->isEmpty()) {
            return $this->sellingPrice($product);
        }

        $prices = $variants
            ->except($overriddenVariantKeys)
            ->map(fn (array $variant): float => $this->sellingPrice($variant))
            ->filter(fn (float $price): bool => $price > 0)
            ->values();

        return $prices->isEmpty() ? null : (float) $prices->min();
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

    private function rulePath(int $ruleIndex, string $suffix = ''): string
    {
        $path = "extensions.ecommerce-b2b-wholesale.rules.{$ruleIndex}";

        return $suffix === '' ? $path : "{$path}.{$suffix}";
    }
}
