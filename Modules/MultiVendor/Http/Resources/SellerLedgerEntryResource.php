<?php

namespace Modules\MultiVendor\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class SellerLedgerEntryResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'entry_type' => $this->entry_type,
            'direction' => $this->direction,
            'currency' => $this->currency,
            'amount' => (float) $this->amount,
            'gross_amount' => (float) $this->gross_amount,
            'commission_amount' => (float) $this->commission_amount,
            'description' => $this->description,
            'available_at' => $this->available_at?->toISOString(),
            'occurred_at' => $this->occurred_at?->toISOString(),
            'order_number' => $this->sellerOrder?->seller_order_number,
            'payout_number' => $this->payout?->payout_number,
        ];
    }
}
