<?php

namespace Modules\OffersPromotions\OfferTypes;

class TieredDiscountHandler extends StandardOfferHandler
{
    public function settingRules(): array
    {
        $valueMaximum = request()->input('discount_type') === 'percentage' ? 100 : 999999999;

        return [
            ...parent::settingRules(),
            'tiers' => ['required', 'array', 'min:2', 'max:10'],
            'tiers.*' => ['required', 'array:minimum_quantity,value'],
            'tiers.*.minimum_quantity' => ['required', 'integer', 'min:2', 'max:1000000', 'distinct'],
            'tiers.*.value' => ['required', 'numeric', 'gt:0', 'max:'.$valueMaximum],
        ];
    }
}
