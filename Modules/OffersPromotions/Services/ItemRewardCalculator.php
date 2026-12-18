<?php

namespace Modules\OffersPromotions\Services;

use Modules\OffersPromotions\Models\Offer;

class ItemRewardCalculator
{
    /**
     * @param  array<int, array<string, mixed>>  $cartItems
     * @param  array<int, array<string, mixed>>  $qualifyingItems
     * @return array{discount_total: float, shipping_discount: float, allocations: array<int|string, float>, reward_quantity: int}|null
     */
    public function calculate(Offer $offer, array $cartItems, array $qualifyingItems): ?array
    {
        $settings = $offer->settings ?? [];
        $buyQuantity = max(1, (int) ($settings['buy_quantity'] ?? 1));
        $getQuantity = max(1, (int) ($settings['reward_quantity'] ?? 1));
        $sameProducts = ($settings['reward_scope'] ?? 'same_products') === 'same_products';
        $qualifyingQuantity = (int) collect($qualifyingItems)->sum(
            fn (array $item): int => max(0, (int) ($item['quantity'] ?? 0)),
        );

        if ($sameProducts) {
            $sets = intdiv($qualifyingQuantity, $buyQuantity + $getQuantity);
            $rewardItems = $qualifyingItems;
        } else {
            $sets = intdiv($qualifyingQuantity, $buyQuantity);
            $rewardProductIds = collect($settings['reward_product_ids'] ?? [])
                ->map(fn ($id): int => (int) $id)->flip();
            $rewardItems = array_values(array_filter(
                $cartItems,
                fn (array $item): bool => $rewardProductIds->has((int) ($item['product_id'] ?? 0)),
            ));
        }

        if (! ($settings['repeat_reward'] ?? true)) {
            $sets = min(1, $sets);
        }
        $availableRewards = (int) collect($rewardItems)->sum(
            fn (array $item): int => max(0, (int) ($item['quantity'] ?? 0)),
        );
        $rewardQuantity = min($availableRewards, $sets * $getQuantity);
        $maximumRewardQuantity = $settings['max_reward_quantity'] ?? null;
        if (filled($maximumRewardQuantity)) {
            $rewardQuantity = min($rewardQuantity, (int) $maximumRewardQuantity);
        }
        if ($rewardQuantity <= 0) {
            return null;
        }

        usort($rewardItems, fn (array $left, array $right): int =>
            $this->unitPriceInMinorUnits($left) <=> $this->unitPriceInMinorUnits($right));
        $remaining = $rewardQuantity;
        $allocations = [];
        foreach ($rewardItems as $item) {
            if ($remaining <= 0) {
                break;
            }
            $units = min($remaining, max(0, (int) ($item['quantity'] ?? 0)));
            $unitPrice = $this->unitPriceInMinorUnits($item);
            $unitDiscount = ($settings['reward_discount_type'] ?? 'percentage') === 'fixed'
                ? min($unitPrice, (int) round((float) ($settings['reward_discount_value'] ?? 0) * 100))
                : min($unitPrice, (int) round($unitPrice * (float) ($settings['reward_discount_value'] ?? 0) / 100));
            $allocations[$item['id']] = ($allocations[$item['id']] ?? 0) + ($unitDiscount * $units);
            $remaining -= $units;
        }

        $discount = array_sum($allocations);
        if ($discount <= 0) {
            return null;
        }

        return [
            'discount_total' => $discount / 100,
            'shipping_discount' => 0.0,
            'allocations' => array_map(fn (int $amount): float => $amount / 100, $allocations),
            'reward_quantity' => $rewardQuantity,
        ];
    }

    /** @param array<string, mixed> $item */
    private function unitPriceInMinorUnits(array $item): int
    {
        return (int) round(
            (float) ($item['line_total'] ?? 0) / max(1, (int) ($item['quantity'] ?? 1)) * 100,
        );
    }
}
