<?php

namespace Modules\Ecommerce\Services;

use App\Models\PaymentTransaction;
use App\Services\PaymentRefundService;
use App\Services\StoreCreditService;
use Illuminate\Validation\ValidationException;
use Modules\Ecommerce\Models\EcommerceOrder;

class EcommercePaymentRefundAllocator
{
    public function __construct(
        private readonly PaymentRefundService $refunds,
        private readonly StoreCreditService $storeCredit,
        private readonly EcommerceSettingsService $settings,
    ) {}

    public function refund(
        EcommerceOrder $order,
        float $amount,
        string $reason,
        ?int $userId,
        array $meta = [],
        string $destination = 'original_payment',
    ): float {
        $amountDue = round(max(0, $amount), 2);
        if ($amountDue <= 0) {
            return 0;
        }
        if ($destination === 'store_credit'
            && (! $order->customer_id || ! $this->settings->value('store_credit.enabled', false))) {
            throw ValidationException::withMessages([
                'refund_destination' => 'Store Credit is unavailable for this customer.',
            ]);
        }

        $payments = PaymentTransaction::query()
            ->where('source_type', EcommerceOrder::MORPH_CLASS)
            ->where('source_id', $order->id)
            ->whereIn('type', ['payment', 'deposit'])
            ->where('status', 'completed')
            ->withSum([
                'refunds as completed_refunds' => fn ($query) => $query->where('status', 'completed'),
            ], 'amount')
            ->oldest('paid_at')
            ->lockForUpdate()
            ->get();

        $available = $payments->sum(fn (PaymentTransaction $payment): float => max(
            0,
            (float) $payment->amount - (float) ($payment->completed_refunds ?? 0),
        ));
        if ($available + 0.001 < $amountDue) {
            throw ValidationException::withMessages([
                'refund' => 'Recorded customer payments do not cover the required refund amount.',
            ]);
        }

        $remaining = $amountDue;
        foreach ($payments as $payment) {
            $paymentAvailable = max(
                0,
                (float) $payment->amount - (float) ($payment->completed_refunds ?? 0),
            );
            $refundAmount = min($remaining, $paymentAvailable);
            if ($refundAmount <= 0) {
                continue;
            }

            if ($destination !== 'store_credit' && filled($payment->gateway_transaction_id)) {
                throw ValidationException::withMessages([
                    'refund' => 'This payment was collected through an online gateway. Refund it from the Payments tab first, then retry this action. The system will not mark a provider refund as completed automatically.',
                ]);
            }

            $refund = $this->refunds->refund($payment, [
                'amount' => round($refundAmount, 2),
                'method' => $destination === 'store_credit' ? 'store_credit' : $payment->method,
                'method_info' => $destination === 'store_credit'
                    ? 'Refunded to customer Store Credit'
                    : 'Refund to original payment method',
                'reference_no' => null,
                'refund_date' => now()->toDateString(),
                'reason' => $reason,
                'refund_destination' => $destination,
                'meta' => [...$meta, 'refund_destination' => $destination],
            ], $userId);

            if ($destination === 'store_credit') {
                $customer = $order->customer()->firstOrFail();
                $this->storeCredit->credit(
                    $customer,
                    $refundAmount,
                    $payment->currency,
                    "ecommerce-refund:{$refund->id}",
                    $refund,
                    "Refund for order {$order->order_number}",
                    $userId,
                    ['order_id' => $order->id, ...$meta],
                );
            }

            $remaining = round($remaining - $refundAmount, 2);
            if ($remaining <= 0) {
                break;
            }
        }

        return $amountDue;
    }

    public function hasRefundableGatewayPayment(EcommerceOrder $order): bool
    {
        if (! in_array($order->payment_status, ['paid', 'partial'], true)) {
            return false;
        }

        return PaymentTransaction::query()
            ->where('source_type', EcommerceOrder::MORPH_CLASS)
            ->where('source_id', $order->id)
            ->whereIn('type', ['payment', 'deposit'])
            ->where('status', 'completed')
            ->whereNotNull('gateway_transaction_id')
            ->withSum([
                'refunds as completed_refunds' => fn ($query) => $query->where('status', 'completed'),
            ], 'amount')
            ->get(['id', 'amount'])
            ->contains(fn (PaymentTransaction $payment): bool => (float) $payment->amount - (float) ($payment->completed_refunds ?? 0) > 0.001
            );
    }
}
