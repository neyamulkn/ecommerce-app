<?php

namespace Modules\OffersPromotions\Services;

use Modules\OffersPromotions\Models\Offer;

class OfferRuleWriter
{
    public function sync(Offer $offer): void
    {
        $conditions = [];
        if ((float) $offer->minimum_purchase > 0) {
            $conditions[] = ['type' => 'cart_subtotal', 'operator' => '>=', 'value' => $offer->minimum_purchase];
        }
        if ($offer->benefit_type === 'quantity_discount') {
            $conditions[] = ['type' => 'minimum_quantity', 'operator' => '>=', 'value' => data_get($offer->settings, 'minimum_quantity')];
        }
        if ($offer->benefit_type === 'tiered_discount') {
            $conditions[] = [
                'type' => 'minimum_quantity',
                'operator' => '>=',
                'value' => collect(data_get($offer->settings, 'tiers', []))->min('minimum_quantity'),
            ];
        }
        if (in_array($offer->benefit_type, ['buy_x_get_y', 'cross_sell'], true)) {
            $conditions[] = [
                'type' => 'minimum_quantity',
                'operator' => '>=',
                'value' => data_get($offer->settings, 'buy_quantity'),
                'configuration' => ['scope' => 'qualifying_products'],
            ];
        }

        $benefit = match ($offer->benefit_type) {
            'bundle_price' => [
                'type' => 'bundle_price',
                'value' => data_get($offer->settings, 'bundle_price'),
                'configuration' => ['minimum_products' => data_get($offer->settings, 'minimum_products')],
            ],
            'price_range' => [
                'type' => 'price_range',
                'min_value' => $offer->minimum_offer_price,
                'max_value' => $offer->maximum_offer_price,
                'seller_can_set_value' => true,
            ],
            'discount_range' => [
                'type' => 'discount_range',
                'min_value' => data_get($offer->settings, 'minimum_seller_discount_percent'),
                'max_value' => data_get($offer->settings, 'maximum_seller_discount_percent'),
                'seller_can_set_value' => true,
            ],
            'fixed_price' => ['type' => 'fixed_price', 'value' => $offer->fixed_offer_price],
            'tiered_discount' => [
                'type' => 'tiered_discount',
                'configuration' => [
                    'discount_type' => $offer->discount_type,
                    'tiers' => data_get($offer->settings, 'tiers', []),
                ],
            ],
            'buy_x_get_y', 'cross_sell', 'free_gift' => [
                'type' => $offer->benefit_type,
                'configuration' => collect($offer->settings)->only([
                    'buy_quantity',
                    'reward_quantity',
                    'reward_scope',
                    'reward_product_ids',
                    'reward_discount_type',
                    'reward_discount_value',
                    'repeat_reward',
                    'max_reward_quantity',
                    'gift_quantity',
                ])->all(),
            ],
            'free_shipping' => [
                'type' => 'free_shipping',
                'configuration' => collect($offer->settings)->only([
                    'shipping_benefit',
                    'maximum_shipping_discount',
                ])->all(),
            ],
            'cashback' => [
                'type' => 'cashback',
                'configuration' => collect($offer->settings)->only([
                    'cashback_type',
                    'cashback_value',
                    'maximum_cashback',
                ])->all(),
            ],
            default => [
                'type' => $offer->discount_type === 'percentage' ? 'percentage_discount' : 'flat_discount',
                'value' => $offer->discount_value,
                'configuration' => $offer->maximum_discount === null
                    ? null
                    : ['maximum_discount' => $offer->maximum_discount],
            ],
        };

        $offer->conditions()->delete();
        if ($conditions !== []) {
            $offer->conditions()->createMany($conditions);
        }
        $offer->benefits()->delete();
        $offer->benefits()->create($benefit);
    }
}
