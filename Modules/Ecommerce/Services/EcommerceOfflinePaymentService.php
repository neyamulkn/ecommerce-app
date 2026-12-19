<?php

namespace Modules\Ecommerce\Services;

use App\Services\Invoice\InvoiceManager;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;
use Modules\Ecommerce\Models\EcommerceOrder;

class EcommerceOfflinePaymentService
{
    public function __construct(
        private readonly InvoiceManager $invoices,
        private readonly EcommerceOrderActivityService $activities,
        private readonly EcommerceOrderNotifier $notifier,
    ) {}

    public function verify(EcommerceOrder $order, ?int $reviewedBy): EcommerceOrder
    {
        $order = DB::transaction(function () use ($order, $reviewedBy): EcommerceOrder {
            $order = EcommerceOrder::query()->lockForUpdate()->findOrFail($order->id);
            $submission = $this->submission($order);

            if ($order->order_status === 'cancelled') {
                throw ValidationException::withMessages([
                    'payment' => 'A cancelled order payment cannot be verified.',
                ]);
            }

            if (($submission['status'] ?? null) === 'verified') {
                return $order;
            }
            if (($submission['status'] ?? null) !== 'pending_review') {
                throw ValidationException::withMessages(['payment' => 'No customer payment submission is waiting for review.']);
            }

            $invoice = $order->invoices()
                ->whereNotIn('status', ['cancelled', 'void'])
                ->lockForUpdate()
                ->firstOrFail();

            if ((float) $invoice->due_amount <= 0) {
                throw ValidationException::withMessages([
                    'payment' => 'This order invoice has no outstanding amount.',
                ]);
            }

            // A cash on delivery customer sent only the advance; the courier collects the rest.
            $advance = (float) data_get($order->metadata, 'cod.advance', 0);
            $due = (float) $invoice->due_amount;

            $this->invoices->recordPayment($invoice, [
                'amount' => $advance > 0 ? min($advance, $due) : $due,
                'method' => $order->payment_method,
                'reference_no' => $submission['reference'] ?? null,
                'received_by' => $reviewedBy,
                'note' => $submission['note'] ?? null,
                'meta' => ['source' => 'customer_checkout_submission'],
            ]);

            $this->updateSubmission($order, $submission, 'verified', $reviewedBy);
            $this->activities->payment($order, 'payment_verified', 'Payment verified', 'The payment was verified.', $reviewedBy, 'admin');
            $order->attachments()->where('status', 'pending_verification')->update([
                'status' => 'verified',
            ]);

            return $order->refresh();
        });
        $this->notifier->paymentVerified($order);

        return $order;
    }

    public function reject(EcommerceOrder $order, ?int $reviewedBy, ?string $reason = null): EcommerceOrder
    {
        $order = DB::transaction(function () use ($order, $reviewedBy, $reason): EcommerceOrder {
            $order = EcommerceOrder::query()->lockForUpdate()->findOrFail($order->id);
            $submission = $this->submission($order);

            if (($submission['status'] ?? null) === 'verified') {
                throw ValidationException::withMessages([
                    'payment' => 'A verified payment cannot be rejected. Use the invoice refund process.',
                ]);
            }
            if (($submission['status'] ?? null) !== 'pending_review') {
                throw ValidationException::withMessages(['payment' => 'No customer payment submission is waiting for review.']);
            }

            $submission['review_reason'] = filled($reason) ? trim((string) $reason) : null;
            $this->updateSubmission($order, $submission, 'rejected', $reviewedBy);
            $description = filled($reason) ? 'Payment details were rejected. Reason: '.trim((string) $reason) : 'Payment details were rejected.';
            $this->activities->payment($order, 'payment_rejected', 'Payment needs attention', $description, $reviewedBy, 'admin');
            $order->attachments()->where('status', 'pending_verification')->update([
                'status' => 'rejected',
            ]);

            return $order->refresh();
        });
        $this->notifier->paymentRejected($order);

        return $order;
    }

    private function submission(EcommerceOrder $order): array
    {
        $submission = data_get($order->metadata, 'payment_submission');

        if (! is_array($submission)) {
            throw ValidationException::withMessages([
                'payment' => 'This order does not have an offline payment submission.',
            ]);
        }

        return $submission;
    }

    private function updateSubmission(
        EcommerceOrder $order,
        array $submission,
        string $status,
        ?int $reviewedBy,
    ): void {
        $metadata = $order->metadata ?? [];
        $metadata['payment_submission'] = [
            ...$submission,
            'status' => $status,
            'reviewed_at' => now()->toIso8601String(),
            'reviewed_by' => $reviewedBy,
        ];
        $order->update(['metadata' => $metadata]);
    }
}
