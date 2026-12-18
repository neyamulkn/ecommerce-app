<?php

namespace Modules\OffersPromotions\OfferTypes;

use Illuminate\Validation\Rule;

class CashbackHandler extends StandardOfferHandler
{
    public function settingRules(): array
    {
        $type = request()->input('settings.cashback_type', 'percentage');

        return [
            ...parent::settingRules(),
            'cashback_type' => ['required', Rule::in(['percentage', 'fixed'])],
            'cashback_value' => ['required', 'numeric', 'gt:0', $type === 'percentage' ? 'max:100' : 'max:999999999'],
            'maximum_cashback' => ['nullable', 'numeric', 'gt:0', 'max:999999999'],
        ];
    }
}
