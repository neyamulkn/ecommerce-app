<?php

namespace Modules\OffersPromotions\OfferTypes;

use Illuminate\Validation\Rule;

class FreeShippingHandler extends StandardOfferHandler
{
    public function settingRules(): array
    {
        $mode = request()->input('settings.shipping_benefit', 'full');

        return [
            ...parent::settingRules(),
            'shipping_benefit' => ['required', Rule::in(['full', 'capped'])],
            'maximum_shipping_discount' => [
                $mode === 'capped' ? 'required' : 'nullable',
                'numeric',
                'gt:0',
                'max:999999999',
            ],
        ];
    }
}
