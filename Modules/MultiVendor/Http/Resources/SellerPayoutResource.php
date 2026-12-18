<?php

namespace Modules\MultiVendor\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class SellerPayoutResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'payout_number' => $this->payout_number,
            'currency' => $this->currency,
            'amount' => (float) $this->amount,
            'status' => $this->status,
            'payment_method' => $this->payment_method,
            'payment_reference' => $this->payment_reference,
            'seller_note' => $this->seller_note,
            'admin_note' => $this->admin_note,
            'requested_at' => $this->requested_at?->toISOString(),
            'processed_at' => $this->processed_at?->toISOString(),
            'paid_at' => $this->paid_at?->toISOString(),
            'seller' => $this->whenLoaded('seller', fn (): array => [
                'id' => $this->seller->id,
                'name' => $this->seller->display_name,
            ]),
            'method' => $this->whenLoaded('payoutMethod', fn () => new SellerPayoutMethodResource($this->payoutMethod)),
            'finance' => $this->when(
                $this->finance_expense_id || $this->finance_payment_id,
                fn (): array => [
                    'expense_id' => $this->finance_expense_id,
                    'expense_no' => $this->whenLoaded('financeExpense', fn () => $this->financeExpense?->expense_no),
                    'payment_id' => $this->finance_payment_id,
                    'payment_no' => $this->whenLoaded('financePayment', fn () => $this->financePayment?->payment_no),
                ],
            ),
        ];
    }
}
