<?php

namespace Modules\OffersPromotions\Services;

use App\Support\ModuleStatus;

class SellerOfferAvailability
{
    public function enabled(): bool
    {
        return ModuleStatus::enabled('multi-vendor')
            && (bool) config('multi-vendor.features.offer_submissions', false);
    }
}
