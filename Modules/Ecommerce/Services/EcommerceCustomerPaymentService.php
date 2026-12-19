<?php

namespace Modules\Ecommerce\Services;

use App\Models\Customer;
use App\Services\AttachmentRegistryService;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Validator;
use Illuminate\Validation\ValidationException;
use Modules\Ecommerce\Models\EcommerceOrder;

class EcommerceCustomerPaymentService
{
    public function __construct(
        private readonly AttachmentRegistryService $attachments,
        private readonly EcommerceOrderActivityService $activities,
        private readonly EcommerceOrderNotifier $notifier,
        private readonly EcommerceSettingsService $settings,
        private readonly EcommerceOnlinePaymentService $onlinePayments,
    ) {}

    public function options(EcommerceOrder $order): array
    {
        $method = $this->settings->checkoutPaymentMethods()->firstWhere('key', $order->payment_method);

        $amount = $this->onlinePayments->amountToPay($order);

        return [
            'online' => $amount > 0 && $this->onlinePayments->methods()->isNotEmpty()
                ? ['amount' => $amount, 'path' => $this->onlinePayments->payPath($order)]
                : null,
            'instructions' => data_get($method?->configuration, 'checkout_instructions'),
            'requires_reference' => (bool) data_get($method?->configuration, 'requires_checkout_reference', false),
            'allows_proof' => (bool) data_get($method?->configuration, 'allows_checkout_proof', false),
        ];
    }

    public function submit(Customer $customer, EcommerceOrder $order, array $data, ?int $userId): EcommerceOrder
    {
        abort_unless((int) $order->customer_id === (int) $customer->id, 404);
        $options = $this->options($order);
        Validator::make($data, [
            'payment_reference' => [$options['requires_reference'] ? 'required' : 'nullable', 'string', 'max:150'],
            'payment_note' => ['nullable', 'string', 'max:1000'],
            'payment_proof' => [
                $options['allows_proof'] ? 'nullable' : 'prohibited',
                'file', 'mimes:jpg,jpeg,png,webp,pdf', 'max:5120',
            ],
        ])->validate();

        $hasDetails = filled($data['payment_reference'] ?? null)
            || ($data['payment_proof'] ?? null) instanceof UploadedFile;
        if (! $hasDetails) {
            throw ValidationException::withMessages(['payment' => 'Enter a payment reference or upload payment proof.']);
        }

        $order = DB::transaction(function () use ($order, $data, $userId): EcommerceOrder {
            $order = EcommerceOrder::query()->lockForUpdate()->findOrFail($order->id);
            $submission = data_get($order->metadata, 'payment_submission');
            if ($order->order_status === 'cancelled' || in_array($order->payment_status, ['paid', 'refunded'], true)) {
                throw ValidationException::withMessages(['payment' => 'Payment details cannot be changed for this order.']);
            }
            if (! is_array($submission) || ! in_array($submission['status'] ?? null, ['awaiting_payment', 'rejected'], true)) {
                throw ValidationException::withMessages(['payment' => 'This payment submission is already waiting for review.']);
            }

            $metadata = $order->metadata ?? [];
            $metadata['payment_submission'] = [
                'status' => 'pending_review',
                'reference' => filled($data['payment_reference'] ?? null) ? trim($data['payment_reference']) : null,
                'note' => filled($data['payment_note'] ?? null) ? trim($data['payment_note']) : null,
                'submitted_at' => now()->toIso8601String(),
                'reviewed_at' => null,
                'reviewed_by' => null,
                'review_reason' => null,
            ];
            $order->update(['metadata' => $metadata]);
            $this->activities->payment(
                $order,
                'payment_submitted',
                'Payment details submitted',
                'Payment details were submitted and are waiting for verification.',
                $userId,
                'customer',
            );

            if (($data['payment_proof'] ?? null) instanceof UploadedFile) {
                $order->attachments()->where('title', 'Payment proof')->update(['status' => 'superseded']);
                $this->attachments->storeUploadedFile(
                    source: $order,
                    file: $data['payment_proof'],
                    directory: 'ecommerce/orders/'.$order->id.'/payment-proofs',
                    context: [
                        'customer_id' => $order->customer_id,
                        'module_key' => 'ecommerce',
                        'title' => 'Payment proof',
                        'status' => 'pending_verification',
                        'uploaded_by' => $userId,
                    ],
                    disk: 'local',
                );
            }

            return $order;
        });

        $this->notifier->paymentSubmitted($order);

        return $order->refresh();
    }
}
