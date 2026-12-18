<?php

namespace Modules\OffersPromotions\OfferTypes;

class QuantityDiscountHandler extends StandardOfferHandler
{
    public function settingRules(): array
    {
        return [
            ...parent::settingRules(),
            'minimum_quantity' => ['required', 'integer', 'min:2', 'max:1000000'],
        ];
    }
}
