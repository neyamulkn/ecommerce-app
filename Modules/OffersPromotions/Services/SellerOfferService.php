<?php

namespace Modules\OffersPromotions\Services;

use Modules\MultiVendor\Models\Seller;
use Modules\OffersPromotions\Models\Offer;

class SellerOfferService
{
    public function __construct(private readonly OfferService $offers) {}

    public function create(Seller $seller, array $data): Offer
    {
        $offer = new Offer([
            'created_by_type' => 'seller',
            'created_by_id' => $seller->id,
        ]);

        return $this->offers->save($offer, $this->safeData($data, 'draft'));
    }

    public function update(Seller $seller, Offer $offer, array $data): Offer
    {
        $offer = $this->owned($seller, $offer);

        return $this->offers->save($offer, $this->safeData($data, $offer->status));
    }

    public function updateStatus(Seller $seller, Offer $offer, string $status): Offer
    {
        return $this->offers->updateStatus($this->owned($seller, $offer), $status);
    }

    public function owned(Seller $seller, Offer $offer): Offer
    {
        abort_unless(
            $offer->created_by_type === 'seller'
                && (int) $offer->created_by_id === (int) $seller->id,
            404,
        );

        return $offer;
    }

    private function safeData(array $data, string $status): array
    {
        $saleMode = $data['sale_mode'] ?? 'standard';

        return [
            ...$data,
            'status' => $status,
            'participation_required' => true,
            'product_scope' => 'products',
            'seller_participation' => false,
            'approval_required' => false,
            'priority' => 100,
            'settings' => [
                'show_countdown' => $saleMode === 'flash',
                'show_offer_badge' => true,
                'badge_text' => '',
                'show_on_product_card' => true,
                'show_on_product_details' => true,
                'feature_on_homepage' => false,
                'show_on_offers_page' => true,
                'show_in_flash_section' => $saleMode === 'flash',
                'show_clearance_badge' => $saleMode === 'clearance',
                'seller_participation_mode' => 'admin_only',
                ...($data['settings'] ?? []),
            ],
            'targets' => [
                'product_ids' => [],
                'category_ids' => [],
                'collection_ids' => [],
                'excluded_product_ids' => [],
                'customer_ids' => [],
                'audience_ids' => [],
                'seller_ids' => [],
            ],
            'eligibility_rules' => $data['eligibility_rules'] ?? [],
        ];
    }
}
