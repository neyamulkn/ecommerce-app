<?php

namespace Modules\Ecommerce\Services;

use App\Models\OnlinePayment;
use App\Support\Payments\GatewayException;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;
use Modules\Ecommerce\Models\EcommerceOrder;

/** Finds payments nobody told us about, and gives back the stock of orders that were never paid online. */
class EcommerceUnpaidOrderService
{
    public function __construct(
        private readonly EcommerceOnlinePaymentService $payments,
        private readonly EcommerceSettingsService $settings,
        private readonly EcommerceOrderLifecycleService $lifecycle,
        private readonly EcommercePaymentRefundAllocator $refunds,
    ) {}

    /** The customer may have paid and closed the browser, while the gateway's message did not reach us. */
    public function checkOpenPayments(int $limit = 100): int
    {
        $silent = [];
        $paid = 0;
        $payments = OnlinePayment::query()
            ->where('source_type', EcommerceOrder::MORPH_CLASS)
            ->whereIn('status', OnlinePayment::OPEN)
            ->whereNotNull('session_reference')
            ->whereBetween('created_at', [now()->subDays(2), now()->subMinutes(5)])
            ->where(fn ($query) => $query->whereNull('checked_at')->orWhere('checked_at', '<', now()->subMinutes(15)))
            ->orderBy('checked_at')
            ->limit($limit)
            ->get();

        foreach ($payments as $payment) {
            if (isset($silent[$payment->gateway])) {
                continue;
            }
            try {
                $paid += $this->payments->settle($payment)->isOpen() ? 0 : 1;
            } catch (GatewayException) {
                $silent[$payment->gateway] = true;
            }
        }

        return $paid;
    }

    public function release(int $limit = 50): int
    {
        $hours = (int) $this->settings->value('payment_handling.release_unpaid_online_after_hours', 0);
        if ($hours <= 0) {
            return 0;
        }

        $released = 0;
        EcommerceOrder::query()
            ->where('order_status', 'pending')
            ->whereIn('payment_status', ['unpaid', 'partial'])
            ->where('placed_at', '<', now()->subHours($hours))
            ->whereNotNull('metadata->online_payment')
            ->whereNull('metadata->online_payment->announced')
            ->whereDoesntHave('shipments', fn ($query) => $query->where('status', '!=', 'cancelled'))
            // Somebody who is paying right now keeps the order a little longer.
            ->whereNotIn('id', OnlinePayment::query()->select('source_id')
                ->where('source_type', EcommerceOrder::MORPH_CLASS)
                ->where('status', OnlinePayment::STARTED)
                ->where('created_at', '>', now()->subMinutes(30)))
            ->orderBy('id')
            ->limit($limit)
            ->get()
            ->each(function (EcommerceOrder $order) use (&$released): void {
                try {
                    $this->payments->check($order, force: true);
                    $released += $this->cancel($order) ? 1 : 0;
                } catch (GatewayException) {
                    // Without an answer it may be paid, so it waits for the next run.
                } catch (ValidationException $exception) {
                    report($exception);
                }
            });

        return $released;
    }

    private function cancel(EcommerceOrder $order): bool
    {
        return DB::transaction(function () use ($order): bool {
            $order = EcommerceOrder::query()->lockForUpdate()->findOrFail($order->id);
            // Store credit used for this order goes back to the customer. Any other money means staff are on it.
            $credit = (float) data_get($order->metadata, 'store_credit_applied', 0);
            if ($order->order_status !== 'pending' || abs((float) $order->activeInvoice?->paid_amount - $credit) > 0.009) {
                return false;
            }
            if ($credit > 0) {
                $this->refunds->refund($order, $credit, 'The online payment was not completed', null, [], 'store_credit');
            }
            $this->lifecycle->transition($order->refresh(), 'cancelled', source: 'system', note: 'The online payment was not completed in time.');

            return true;
        });
    }
}
