<?php

namespace App\Services;

use App\Models\Invoice;
use App\Models\PaymentTransaction;
use App\Services\Invoice\InvoiceManager;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class PaymentRefundService
{
    public function __construct(
        private readonly InvoiceManager $invoices,
        private readonly CurrencyService $currencies,
    ) {}

    public function refund(PaymentTransaction $originalPayment, array $data, ?int $userId): PaymentTransaction
    {
        $refund = DB::transaction(function () use ($originalPayment, $data, $userId): PaymentTransaction {
            $originalPayment = PaymentTransaction::query()
                ->lockForUpdate()
                ->findOrFail($originalPayment->id);

            $this->ensureRefundable($originalPayment);

            $alreadyRefunded = (float) PaymentTransaction::query()
                ->where('original_payment_id', $originalPayment->id)
                ->where('type', 'refund')
                ->where('status', 'completed')
                ->sum('amount');
            $remaining = max(0, round((float) $originalPayment->amount - $alreadyRefunded, 2));
            $amount = round((float) $data['amount'], 2);
            $gatewaySettlement = filled($originalPayment->gateway_transaction_id);

            if ($amount > $remaining) {
                throw ValidationException::withMessages([
                    'amount' => 'Refund amount cannot exceed the remaining refundable amount.',
                ]);
            }

            $refund = PaymentTransaction::query()->create([
                'original_payment_id' => $originalPayment->id,
                'invoice_id' => $originalPayment->invoice_id,
                'source_type' => $originalPayment->source_type,
                'source_id' => $originalPayment->source_id,
                'module_key' => $originalPayment->module_key,
                'customer_id' => $originalPayment->customer_id,
                'type' => 'refund',
                'direction' => 'debit',
                'amount' => $amount,
                'currency' => $this->currencies->resolveCode($originalPayment->currency),
                'method' => $data['method'],
                'method_info' => $data['method_info'] ?? data_get($data, 'meta.payment_details.method_info'),
                'status' => 'completed',
                'reference_no' => $data['reference_no'] ?? null,
                'paid_at' => $data['refund_date'],
                'received_by' => $userId,
                'note' => $data['reason'],
                'meta' => array_merge($data['meta'] ?? [], [
                    'refund_reason' => $data['reason'],
                    'refund_destination_type' => $data['refund_destination'] ?? 'original_payment',
                    'refund_destination' => $data['method_info'],
                    'settlement_mode' => ($data['refund_destination'] ?? null) === 'store_credit'
                        ? 'store_credit'
                        : ($data['settlement_mode'] ?? ($gatewaySettlement ? 'gateway_manual_confirmation' : 'manual')),
                    'original_payment_no' => $originalPayment->payment_no,
                    'original_gateway_transaction_id' => $originalPayment->gateway_transaction_id,
                    'refunded_at' => now()->toISOString(),
                    'refunded_by' => $userId,
                ]),
            ]);

            if ($originalPayment->invoice_id) {
                $invoice = Invoice::query()->lockForUpdate()->find($originalPayment->invoice_id);
                if ($invoice) {
                    $this->invoices->syncPaymentTotals($invoice);
                }
            }

            return $refund;
        });

        return $refund->refresh();
    }

    private function ensureRefundable(PaymentTransaction $payment): void
    {
        if (! in_array($payment->type, ['payment', 'deposit'], true)) {
            throw ValidationException::withMessages([
                'payment' => 'Only a customer payment or advance can be refunded.',
            ]);
        }

        if ($payment->status !== 'completed') {
            throw ValidationException::withMessages([
                'payment' => 'Only a completed payment can be refunded.',
            ]);
        }

        if ($payment->expense_id) {
            throw ValidationException::withMessages([
                'payment' => 'Expense payments cannot use the customer refund process.',
            ]);
        }
    }
}
