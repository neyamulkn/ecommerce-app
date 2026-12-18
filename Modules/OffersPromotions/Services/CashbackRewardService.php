<?php

namespace Modules\OffersPromotions\Services;

use App\Services\StoreCreditService;
use App\Models\CustomerStoreCreditTransaction;
use Modules\Ecommerce\Models\EcommerceOrder;

class CashbackRewardService
{
    public function __construct(private readonly StoreCreditService $credits) {}

    public function sync(EcommerceOrder $order): void
    {
        $order->loadMissing('customer');
        $cashback = data_get($order->metadata, 'promotion.cashback_amount');
        $offerId = (int) data_get($order->metadata, 'promotion.id');
        if (! $order->customer || ! $offerId || ! is_numeric($cashback) || (float) $cashback <= 0) {
            return;
        }

        if ($order->order_status === 'completed' && $order->payment_status === 'paid') {
            $this->credits->credit(
                $order->customer,
                (float) $cashback,
                $order->currency,
                "offer-cashback:{$offerId}:order:{$order->id}",
                $order,
                "Cashback for order {$order->order_number}",
                meta: ['offer_id' => $offerId, 'order_number' => $order->order_number],
            );

            return;
        }

        if ($order->payment_status === 'refunded') {
            if (! CustomerStoreCreditTransaction::query()
                ->where('idempotency_key', "offer-cashback:{$offerId}:order:{$order->id}")
                ->exists()) {
                return;
            }
            $this->credits->clawback(
                $order->customer,
                (float) $cashback,
                $order->currency,
                "offer-cashback-reversal:{$offerId}:order:{$order->id}",
                $order,
                "Cashback reversed for refunded order {$order->order_number}",
                meta: ['offer_id' => $offerId, 'order_number' => $order->order_number],
            );
        }
    }
}
