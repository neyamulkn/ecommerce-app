<?php

namespace Modules\OffersPromotions\Contracts;

use App\Services\Discounts\Data\DiscountBenefit;
use Modules\OffersPromotions\Models\Offer;

interface OfferTypeHandler
{
    /** @return array<string, array<int, mixed>> */
    public function settingRules(): array;

    /** @return array<int, string> */
    public function settingKeys(): array;

    /** @param array<int, array<string, mixed>> $lines */
    public function eligibleLines(Offer $offer, array $lines, bool $cartContext): array;

    public function benefit(Offer $offer, int $eligibleSubtotal): DiscountBenefit;
}
