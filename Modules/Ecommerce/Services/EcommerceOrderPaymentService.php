<?php

namespace Modules\Ecommerce\Services;

use App\Models\PaymentTransaction;
use App\Services\Invoice\InvoiceManager;
use App\Services\Payment\PaymentTransactionManager;
use App\Services\PaymentRefundService;
use App\Services\StoreCreditService;
use App\Support\PaymentMethodDetails;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;
use Modules\Ecommerce\Models\EcommerceOrder;

class EcommerceOrderPaymentService
{
    public function __construct(
        private readonly InvoiceManager $invoices,
        private readonly PaymentTransactionManager $paymentTransactions,
        private readonly PaymentRefundService $refunds,
        private readonly EcommerceOrderActivityService $activities,
        private readonly EcommerceOrderNotifier $notifier,
        private readonly StoreCreditService $storeCredit,
        private readonly EcommerceSettingsService $settings,
    ) {}

    public function collect(EcommerceOrder $order, array $data, ?int $receivedBy = null): PaymentTransaction
    {
        $payment = DB::transaction(function () use ($order, $data, $receivedBy): PaymentTransaction {
            $order = EcommerceOrder::query()->lockForUpdate()->findOrFail($order->id);

            if ($order->order_status === 'cancelled') {
                throw ValidationException::withMessages([
                    'order' => 'A cancelled order cannot receive payments.',
                ]);
            }

            $invoice = $order->activeInvoice()->first();
            if (! $invoice || (int) ($data['invoice_id'] ?? 0) !== (int) $invoice->id) {
                throw ValidationException::withMessages([
                    'invoice_id' => 'The active order invoice could not be matched.',
                ]);
            }

            if (
                ($data['method'] ?? null) === EcommerceOrder::CASH_ON_DELIVERY_METHOD
                || ! PaymentMethodDetails::supports((string) ($data['method'] ?? ''), ['receive'])
            ) {
                throw ValidationException::withMessages([
                    'method' => 'Select an active customer payment method. Cash on delivery is an order term, not a received payment.',
                ]);
            }

            $payment = $this->invoices->recordPayment($invoice, [
                ...$data,
                'type' => 'payment',
                'direction' => 'credit',
                'module_key' => 'ecommerce',
                'customer_id' => $order->customer_id,
                'received_by' => $receivedBy,
                'status' => 'completed',
                'paid_at' => $data['paid_at'] ?? now(),
                'meta' => [
                    ...($data['meta'] ?? []),
                    'source' => 'admin_order_details',
                ],
            ]);

            $this->activities->payment(
                $order,
                'payment_received',
                'Payment received',
                "Payment {$payment->payment_no} was recorded for {$payment->currency} {$payment->amount}.",
                $receivedBy,
                'admin',
            );

            return $payment;
        });

        $this->notifier->paymentReceived(
            $order->refresh(),
            (float) $payment->amount,
            $payment->currency,
            $payment->payment_no,
        );

        return $payment;
    }

    public function void(
        EcommerceOrder $order,
        PaymentTransaction $payment,
        string $reason,
        ?int $userId = null,
    ): PaymentTransaction {
        $payment = DB::transaction(function () use ($order, $payment, $reason, $userId): PaymentTransaction {
            $this->ensureBelongsToOrder($order, $payment);
            $payment = $this->paymentTransactions->void($payment, $reason, $userId);

            $this->activities->payment(
                $order,
                'payment_cancelled',
                'Payment cancelled',
                "Payment {$payment->payment_no} was cancelled. Reason: {$reason}",
                $userId,
                'admin',
            );

            return $payment;
        });
        $this->notifier->paymentCancelled($order->refresh(), $payment->payment_no);

        return $payment;
    }

    public function refund(
        EcommerceOrder $order,
        PaymentTransaction $payment,
        array $data,
        ?int $userId = null,
    ): PaymentTransaction {
        $refund = DB::transaction(function () use ($order, $payment, $data, $userId): PaymentTransaction {
            $this->ensureBelongsToOrder($order, $payment);
            $refund = $this->refunds->refund($payment, $data, $userId);

            if (($data['refund_destination'] ?? 'original_payment') === 'store_credit') {
                if (! $this->settings->value('store_credit.enabled', false) || ! $order->customer_id) {
                    throw ValidationException::withMessages([
                        'refund_destination' => 'Store Credit is unavailable for this customer.',
                    ]);
                }
                $customer = $order->customer()->firstOrFail();
                $this->storeCredit->credit(
                    $customer,
                    (float) $refund->amount,
                    $refund->currency,
                    "ecommerce-refund:{$refund->id}",
                    $refund,
                    "Refund for order {$order->order_number}",
                    $userId,
                    ['order_id' => $order->id, 'payment_id' => $payment->id],
                );
            }

            $this->activities->payment(
                $order,
                'payment_refunded',
                'Payment refunded',
                ($data['refund_destination'] ?? 'original_payment') === 'store_credit'
                    ? "Refund {$refund->payment_no} added {$refund->currency} {$refund->amount} to customer Store Credit."
                    : "Refund {$refund->payment_no} was recorded for {$refund->currency} {$refund->amount}.",
                $userId,
                'admin',
            );

            return $refund;
        });
        $this->notifier->paymentRefunded(
            $order->refresh(),
            (float) $refund->amount,
            $refund->currency,
            $refund->payment_no,
            $data['refund_destination'] ?? 'original_payment',
        );

        return $refund;
    }

    public function findForOrder(EcommerceOrder $order, int $paymentId): PaymentTransaction
    {
        return PaymentTransaction::query()
            ->whereKey($paymentId)
            ->where('source_type', EcommerceOrder::MORPH_CLASS)
            ->where('source_id', $order->id)
            ->firstOrFail();
    }

    public function findForReceipt(EcommerceOrder $order, int $paymentId): PaymentTransaction
    {
        return $this->findForOrder($order, $paymentId)->load([
            'invoice:id,invoice_no,billing_name,billing_email,billing_phone,total,paid_amount,due_amount,currency,payment_status,reference_no',
            'source',
            'customer:id,name,email,phone',
            'receiver:id,name',
            'originalPayment:id,payment_no',
        ]);
    }

    private function ensureBelongsToOrder(EcommerceOrder $order, PaymentTransaction $payment): void
    {
        abort_unless(
            $payment->source_type === EcommerceOrder::MORPH_CLASS
            && (int) $payment->source_id === (int) $order->id,
            404,
        );
    }
}
