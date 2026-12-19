<?php

namespace Modules\Ecommerce\Services;

use App\Contracts\Payments\PaymentGateway;
use App\Models\OnlinePayment;
use App\Models\OnlinePaymentRefund;
use App\Models\PaymentTransaction;
use App\Services\Payment\PaymentGateways;
use App\Support\Payments\GatewayException;
use App\Support\Payments\GatewayRefund;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use Modules\Ecommerce\Models\EcommerceOrder;

/** Sends money back through the gateway it came from. */
class EcommerceOnlineRefundService
{
    public function __construct(
        private readonly PaymentGateways $gateways,
        private readonly EcommerceOrderPaymentService $orderPayments,
        private readonly EcommerceOrderActivityService $activities,
        private readonly EcommerceOrderNotifier $notifier,
    ) {}

    /** Refunds (a part of) a recorded payment and writes it in the accounts. */
    public function refund(EcommerceOrder $order, PaymentTransaction $payment, float $amount, string $reason, ?int $userId): void
    {
        $online = OnlinePayment::query()
            ->where('payment_transaction_id', $payment->id)
            ->where('source_type', $order->getMorphClass())
            ->where('source_id', $order->id)
            ->first() ?? $this->fail('This payment was not taken online.');

        $this->send($online, $amount, $reason, $userId, function (OnlinePaymentRefund $refund, PaymentGateway $gateway) use ($order, $payment, $userId): void {
            $transaction = $this->orderPayments->refund($order, $payment, [
                'amount' => (float) $refund->amount,
                'method' => $gateway->key(),
                'method_info' => "{$gateway->name()} refund",
                'reference_no' => $refund->gateway_reference ?: $refund->number,
                'refund_date' => now(business_timezone())->toDateString(),
                'reason' => $refund->reason,
                'refund_destination' => 'original_payment',
                'settlement_mode' => 'gateway',
                'meta' => ['online_payment_refund_id' => $refund->id],
            ], $userId);
            $refund->update(['payment_transaction_id' => $transaction->id]);
        });
    }

    /** Gives back money that never belonged to the order (see OnlinePayment::REVIEW). */
    public function refundReview(EcommerceOrder $order, OnlinePayment $payment, ?int $userId): void
    {
        $this->ensureReview($order, $payment);
        $this->send($payment, (float) $payment->amount, (string) $payment->note, $userId, function (OnlinePaymentRefund $refund, PaymentGateway $gateway) use ($order, $payment, $userId): void {
            $payment->update(['status' => OnlinePayment::CLOSED]);
            $this->activities->payment($order, 'payment_refunded', 'Online payment sent back',
                "{$gateway->name()} is sending {$payment->currency} {$refund->amount} back to the customer.", $userId, 'admin');
        });
    }

    /** Staff solved it another way. */
    public function closeReview(EcommerceOrder $order, OnlinePayment $payment, ?int $userId): void
    {
        $this->ensureReview($order, $payment);
        $payment->update(['status' => OnlinePayment::CLOSED]);
        $this->activities->payment($order, 'online_payment_closed', 'Online payment checked',
            "Payment {$payment->number} was marked as handled.", $userId, 'admin');
    }

    /** Asks whether accepted refunds reached the customer. */
    public function refreshOpen(int $limit = 50): int
    {
        $checked = 0;
        OnlinePaymentRefund::query()
            ->with('onlinePayment.source')
            ->where('status', OnlinePaymentRefund::PROCESSING)
            ->whereNotNull('gateway_reference')
            ->where('created_at', '>', now()->subDays(45))
            ->where(fn ($query) => $query->whereNull('checked_at')->orWhere('checked_at', '<', now()->subHours(6)))
            ->orderBy('checked_at')
            ->limit($limit)
            ->get()
            ->each(function (OnlinePaymentRefund $refund) use (&$checked): void {
                $gateway = $this->gateways->ready($refund->onlinePayment->gateway);
                if (! $gateway) {
                    return;
                }
                $refund->update(['checked_at' => now()]);
                try {
                    $answer = $gateway->refundStatus($refund->gateway_reference);
                } catch (GatewayException) {
                    return;
                }
                $checked++;
                if ($answer->state === GatewayRefund::PROCESSING) {
                    return;
                }
                $refused = $answer->state === GatewayRefund::REFUSED;
                $note = $refused
                    ? "{$gateway->name()} did not complete the refund of {$refund->onlinePayment->currency} {$refund->amount}. Check it in their dashboard.".($answer->note ? " {$answer->note}" : '')
                    : null;
                $refund->update(['status' => $answer->state, 'note' => $note ? Str::limit($note, 250) : null]);
                $order = $refund->onlinePayment->source;
                if ($refused && $order instanceof EcommerceOrder) {
                    $this->activities->payment($order, 'online_refund_refused', 'Online refund needs attention', $note);
                    $this->notifier->onlinePaymentNeedsAttention($order, "{$order->order_number}: {$note}");
                }
            });

        return $checked;
    }

    private function send(OnlinePayment $payment, float $amount, string $reason, ?int $userId, callable $record): void
    {
        $gateway = $this->gateways->ready($payment->gateway) ?? $this->fail('This payment gateway is not set up any more.');
        if (blank($payment->gateway_reference)) {
            $this->fail("The payment has no {$gateway->name()} reference. Refund it in their dashboard.");
        }
        $refund = $this->reserve($payment, round($amount, 2), $reason, $userId, $gateway);

        try {
            $answer = $gateway->refund($payment->gateway_reference, $refund->number, (float) $refund->charged_amount, $refund->reason);
        } catch (GatewayException $exception) {
            $refund->update([
                'note' => Str::limit($exception->getMessage(), 250),
                ...($exception->uncertain ? [] : ['status' => OnlinePaymentRefund::REFUSED]),
            ]);
            $this->fail($exception->uncertain
                ? $exception->getMessage().' Press refund again with the same amount: the money is never sent twice.'
                : $exception->getMessage());
        }

        DB::transaction(function () use ($refund, $answer, $record, $gateway): void {
            $refund = OnlinePaymentRefund::query()->lockForUpdate()->findOrFail($refund->id);
            if ($refund->status !== OnlinePaymentRefund::REQUESTED) {
                // Two people pressed refund at the same time.
                return;
            }
            $refund->update([
                'status' => $answer->state === GatewayRefund::REFUNDED ? OnlinePaymentRefund::REFUNDED : OnlinePaymentRefund::PROCESSING,
                'gateway_reference' => $answer->reference,
                'note' => null,
            ]);
            $record($refund, $gateway);
        });
    }

    private function reserve(OnlinePayment $payment, float $amount, string $reason, ?int $userId, PaymentGateway $gateway): OnlinePaymentRefund
    {
        return DB::transaction(function () use ($payment, $amount, $reason, $userId, $gateway): OnlinePaymentRefund {
            $payment = OnlinePayment::query()->lockForUpdate()->with('refunds')->findOrFail($payment->id);
            $waiting = $payment->refunds->firstWhere('status', OnlinePaymentRefund::REQUESTED);
            if ($waiting) {
                if (abs((float) $waiting->amount - $amount) > 0.001) {
                    $this->fail("{$gateway->name()} has not answered the refund of {$payment->currency} {$waiting->amount} yet. Send that amount again first.");
                }

                return $waiting;
            }

            $sent = $payment->refunds->where('status', '!=', OnlinePaymentRefund::REFUSED);
            // A part may also have been given back by hand or as store credit.
            $recorded = $payment->transaction
                ? (float) $payment->transaction->refunds()->where('status', 'completed')->sum('amount')
                : (float) $sent->sum('amount');
            $open = round((float) ($payment->transaction->amount ?? $payment->amount) - $recorded, 2);
            if ($amount <= 0 || $amount > $open + 0.001) {
                throw ValidationException::withMessages(['amount' => "At most {$payment->currency} ".number_format(max(0, $open), 2).' can be refunded.']);
            }

            $chargedLeft = round((float) $payment->charged_amount - (float) $sent->sum('charged_amount'), 2);
            $charged = $sent->isEmpty() && abs($amount - (float) $payment->amount) < 0.001
                ? $chargedLeft
                : min($chargedLeft, round((float) $payment->charged_amount * $amount / (float) $payment->amount, 2));

            return $payment->refunds()->create([
                'number' => 'R'.$payment->id.'-'.Str::upper(Str::random(14)),
                'amount' => $amount,
                'charged_amount' => $charged,
                'status' => OnlinePaymentRefund::REQUESTED,
                'reason' => Str::limit($reason, 250),
                'created_by' => $userId,
            ]);
        });
    }

    private function ensureReview(EcommerceOrder $order, OnlinePayment $payment): void
    {
        abort_unless($payment->source_type === $order->getMorphClass() && (int) $payment->source_id === (int) $order->id, 404);
        if ($payment->status !== OnlinePayment::REVIEW) {
            $this->fail('This payment was already handled.');
        }
    }

    private function fail(string $message): never
    {
        throw ValidationException::withMessages(['payment' => $message]);
    }
}
