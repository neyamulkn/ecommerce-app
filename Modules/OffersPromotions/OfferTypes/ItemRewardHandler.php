<?php

namespace Modules\OffersPromotions\OfferTypes;

use Illuminate\Validation\Rule;

class ItemRewardHandler extends StandardOfferHandler
{
    public function settingRules(): array
    {
        $crossSell = request()->input('benefit_type') === 'cross_sell';
        $freeGift = request()->input('benefit_type') === 'free_gift';
        $rewardScope = ($crossSell || $freeGift) ? 'specific_products' : request()->input('settings.reward_scope');
        $discountType = request()->input('settings.reward_discount_type', 'percentage');

        return [
            ...parent::settingRules(),
            'buy_quantity' => ['required', 'integer', 'min:1', 'max:1000000'],
            'reward_quantity' => ['required', 'integer', 'min:1', 'max:1000000'],
            'reward_scope' => ['required', Rule::in(['same_products', 'specific_products'])],
            'reward_product_ids' => [
                $rewardScope === 'specific_products' ? 'required' : 'nullable',
                'array',
                'min:1',
                'max:100',
            ],
            'reward_product_ids.*' => ['integer', 'distinct', 'exists:ecommerce_products,id'],
            'reward_discount_type' => ['required', Rule::in(['percentage', 'fixed'])],
            'reward_discount_value' => [
                'required',
                'numeric',
                'gt:0',
                $discountType === 'percentage' ? 'max:100' : 'max:999999999',
            ],
            'repeat_reward' => ['required', 'boolean'],
            'max_reward_quantity' => ['nullable', 'integer', 'min:1', 'max:1000000'],
            'gift_quantity' => [$freeGift ? 'required' : 'nullable', 'integer', 'min:1', 'max:100'],
        ];
    }
}
