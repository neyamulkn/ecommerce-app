<?php

namespace Modules\OffersPromotions\Services;

use InvalidArgumentException;
use Modules\OffersPromotions\Contracts\OfferTypeHandler;

class OfferBenefitRegistry
{
    public function definition(string $benefitType): array
    {
        $definition = config("offers-promotions.benefit_types.{$benefitType}");
        if (! is_array($definition)) {
            throw new InvalidArgumentException("Offer benefit [{$benefitType}] is not registered.");
        }

        return $definition;
    }

    public function handler(string $benefitType): OfferTypeHandler
    {
        $handler = $this->definition($benefitType)['handler'] ?? null;
        if (! is_string($handler) || ! is_a($handler, OfferTypeHandler::class, true)) {
            throw new InvalidArgumentException("Offer benefit [{$benefitType}] has no valid handler.");
        }

        return app($handler);
    }

    public function keys(): array
    {
        return $this->checkoutKeys();
    }

    public function checkoutKeys(?string $family = null): array
    {
        return collect(config('offers-promotions.benefit_types', []))
            ->filter(fn (array $definition): bool => ($definition['checkout_enabled'] ?? false)
                && ($family === null || ($definition['family'] ?? null) === $family))
            ->keys()->all();
    }

    public function pricingMode(string $benefitType): string
    {
        return (string) ($this->definition($benefitType)['pricing_mode'] ?? 'automatic');
    }

    public function discountType(string $benefitType, string $fallback = 'percentage'): string
    {
        return (string) ($this->definition($benefitType)['discount_type'] ?? $fallback);
    }

    public function family(string $benefitType): string
    {
        return (string) ($this->definition($benefitType)['family'] ?? 'product_price');
    }

    public function settingKeys(): array
    {
        return collect(array_keys(config('offers-promotions.benefit_types', [])))
            ->flatMap(fn (string $type): array => $this->handler($type)->settingKeys())
            ->unique()->values()->all();
    }

    public function settingRules(string $benefitType): array
    {
        return collect($this->handler($benefitType)->settingRules())
            ->mapWithKeys(fn (array $rules, string $key): array => ["settings.{$key}" => $rules])
            ->all();
    }

    public function sanitizeSettings(string $benefitType, array $settings): array
    {
        return collect($settings)->only($this->handler($benefitType)->settingKeys())
            ->reject(fn (mixed $value): bool => $value === null || $value === '')
            ->all();
    }

    public function metadata(): array
    {
        return collect(config('offers-promotions.benefit_types', []))
            ->filter(fn (array $definition): bool => (bool) ($definition['checkout_enabled'] ?? false))
            ->map(function (array $definition, string $key): array {
                unset($definition['handler']);

                return ['value' => $key, ...$definition];
            })->values()->all();
    }
}
