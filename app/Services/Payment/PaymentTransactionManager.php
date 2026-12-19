<?php

namespace App\Services\Payment;

use App\Models\ActivityTimeline;
use App\Models\Attachment;
use App\Models\Expense;
use App\Models\Invoice;
use App\Models\Media;
use App\Models\Mediable;
use App\Models\PaymentTransaction;
use App\Services\Expense\ExpenseManager;
use App\Services\Invoice\InvoiceManager;
use App\Services\MediaService;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class PaymentTransactionManager
{
    public function __construct(
        private readonly ExpenseManager $expenseManager,
        private readonly InvoiceManager $invoiceManager,
        private readonly MediaService $mediaService,
    ) {}

    public function void(PaymentTransaction $payment, string $reason, ?int $userId = null): PaymentTransaction
    {
        $payment = DB::transaction(function () use ($payment, $reason, $userId): PaymentTransaction {
            $payment = PaymentTransaction::query()->lockForUpdate()->findOrFail($payment->id);

            if ($payment->status !== 'completed' || ! in_array($payment->type, ['payment', 'deposit', 'expense_payment'], true)) {
                throw ValidationException::withMessages([
                    'payment' => 'Only a completed payment or advance can be cancelled.',
                ]);
            }

            if (data_get($payment->meta, 'source') === 'online_payment') {
                throw ValidationException::withMessages([
                    'payment' => "Payment {$payment->payment_no} was taken online, so the money is real. Refund it instead.",
                ]);
            }

            if ($payment->refunds()->where('status', 'completed')->exists()) {
                throw ValidationException::withMessages([
                    'payment' => 'A payment with processed refunds cannot be cancelled.',
                ]);
            }

            return $payment->expense_id
                ? $this->expenseManager->voidPayment($payment, $reason, $userId)
                : $this->voidInvoicePayment($payment, $reason, $userId);
        });

        return $payment->refresh();
    }

    public function cancelInvoice(
        Invoice $invoice,
        string $status = 'cancelled',
        ?int $userId = null,
    ): Invoice {
        return DB::transaction(function () use ($invoice, $status, $userId): Invoice {
            $invoice = Invoice::query()->lockForUpdate()->findOrFail($invoice->id);

            if (in_array($invoice->status, ['cancelled', 'void'], true)) {
                return $invoice;
            }

            if ($invoice->status === 'draft' && $invoice->payments()->exists()) {
                $invoice = $this->invoiceManager->markSent($invoice, $userId);
            }

            $payments = $invoice->payments()
                ->where('status', 'completed')
                ->whereIn('type', ['payment', 'deposit'])
                ->withSum([
                    'refunds as refunded_amount' => fn ($query) => $query->where('status', 'completed'),
                ], 'amount')
                ->lockForUpdate()
                ->get();

            $partiallyRefundedPayment = $payments->first(function (PaymentTransaction $payment): bool {
                $refundedAmount = (float) ($payment->refunded_amount ?? 0);

                return $refundedAmount > 0.009
                    && $refundedAmount < (float) $payment->amount - 0.009;
            });

            if ($partiallyRefundedPayment) {
                throw ValidationException::withMessages([
                    'status' => "Payment {$partiallyRefundedPayment->payment_no} is partially refunded. Refund its remaining balance before cancelling the invoice.",
                ]);
            }

            foreach ($payments as $payment) {
                if ((float) ($payment->refunded_amount ?? 0) >= (float) $payment->amount - 0.009) {
                    continue;
                }

                $this->void(
                    $payment,
                    'Invoice '.$invoice->invoice_no.' '.$status,
                    $userId,
                );
            }

            return $this->invoiceManager->cancel($invoice, $status);
        });
    }

    public function bulkAction(array $payload, ?int $userId = null): array
    {
        $ids = array_values(array_unique($payload['selection']['ids']));
        $payments = PaymentTransaction::query()->whereKey($ids)->get();
        $processed = 0;

        foreach ($payments as $payment) {
            try {
                if ($payload['action'] === 'delete') {
                    $this->deleteCancelled($payment);
                } else {
                    $this->void($payment, $payload['values']['reason'], $userId);
                }
                $processed++;
            } catch (ValidationException) {
                // Another request may have changed the payment after list selection.
            }
        }

        return [
            'action' => $payload['action'],
            'requested_count' => count($ids),
            'processed_count' => $processed,
            'skipped_count' => count($ids) - $processed,
        ];
    }

    public function deleteCancelled(PaymentTransaction $payment): void
    {
        DB::transaction(function () use ($payment): void {
            $payment = PaymentTransaction::query()->lockForUpdate()->findOrFail($payment->id);

            if ($payment->status !== 'cancelled') {
                throw ValidationException::withMessages([
                    'payment' => 'Cancel this transaction before deleting it.',
                ]);
            }

            $attachmentMediaIds = Attachment::query()
                ->where('attachable_type', PaymentTransaction::class)
                ->where('attachable_id', $payment->id)
                ->pluck('media_id')
                ->filter()
                ->unique()
                ->values();

            Attachment::query()
                ->where('attachable_type', PaymentTransaction::class)
                ->where('attachable_id', $payment->id)
                ->delete();

            ActivityTimeline::query()
                ->where('subject_type', PaymentTransaction::class)
                ->where('subject_id', $payment->id)
                ->where('is_audit_event', false)
                ->delete();

            $invoiceId = $payment->invoice_id;
            $expenseId = $payment->expense_id;

            $payment->delete();

            if ($invoiceId && ($invoice = Invoice::query()->find($invoiceId))) {
                $this->invoiceManager->syncPaymentTotals($invoice);
            }
            if ($expenseId && ($expense = Expense::query()->find($expenseId))) {
                $this->expenseManager->syncPaymentTotals($expense);
            }

            Media::withTrashed()
                ->whereIn('id', $attachmentMediaIds)
                ->where('library_visible', false)
                ->get()
                ->each(function (Media $media): void {
                    $isReferenced = Attachment::query()->where('media_id', $media->id)->exists()
                        || Mediable::query()->where('media_id', $media->id)->exists();

                    if ($isReferenced) {
                        return;
                    }

                    $this->mediaService->deleteFiles($media);
                    $media->forceDelete();
                });
        });
    }

    private function voidInvoicePayment(PaymentTransaction $payment, ?string $reason, ?int $userId): PaymentTransaction
    {
        $payment->forceFill([
            'status' => 'cancelled',
            'note' => trim(($payment->note ? $payment->note."\n" : '').'Cancelled'.($reason ? ": {$reason}" : '.')),
            'meta' => array_merge($payment->meta ?? [], [
                'void_reason' => $reason,
                'voided_at' => now()->toISOString(),
                'voided_by' => $userId,
            ]),
        ])->save();

        if ($payment->invoice_id && ($invoice = Invoice::query()->find($payment->invoice_id))) {
            $this->invoiceManager->syncPaymentTotals($invoice);
        }

        return $payment->refresh();
    }
}
