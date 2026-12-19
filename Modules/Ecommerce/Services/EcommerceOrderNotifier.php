<?php

namespace Modules\Ecommerce\Services;

use App\Models\User;
use App\Services\NotificationService;
use App\Services\NotificationSettingsService;
use App\Support\EmailBrand;
use Illuminate\Support\Facades\Log;
use Modules\Ecommerce\Models\EcommerceOrder;
use Modules\Ecommerce\Support\OrderEmailSummary;
use Throwable;

class EcommerceOrderNotifier
{
    public function __construct(
        private readonly NotificationService $notifications,
        private readonly NotificationSettingsService $notificationSettings,
    ) {}

    public function orderPlaced(EcommerceOrder $order): void
    {
        $this->send(
            $order,
            'order_placed',
            'Thanks for your order',
            "We received order {$order->order_number} and will keep you updated at every step.",
            $this->channels('orders', 'order_received'),
            ['summary' => ['payment_instructions' => true]],
        );
        $this->sendTeam(
            $order,
            'new_order',
            'New order placed',
            "{$order->customer_name} placed order {$order->order_number}.",
            'ecommerce-orders',
            $this->channels('orders', 'new_order'),
        );
    }

    public function statusChanged(EcommerceOrder $order, ?string $note = null): void
    {
        $label = EcommerceOrder::statusLabel($order->order_status);
        $this->send(
            $order,
            'order_status_changed',
            "Order {$label}",
            "Order {$order->order_number} is now {$label}.".(filled($note) ? ' Reason: '.trim($note) : ''),
            $this->channels('orders', $order->order_status),
        );
    }

    public function cancelledByCustomer(EcommerceOrder $order, string $reason): void
    {
        $this->sendTeam(
            $order,
            'cancelled_by_customer',
            'Order cancelled by customer',
            "{$order->customer_name} cancelled order {$order->order_number}. Reason: {$reason}",
            'ecommerce-orders-cancel',
            $this->channels('orders', 'cancelled'),
        );
    }

    public function itemsCancelled(EcommerceOrder $order, int $quantity, float $refundAmount): void
    {
        $message = "{$quantity} item(s) were removed from order {$order->order_number}.";
        if ($refundAmount > 0) {
            $message .= ' A refund of '.$order->currency.' '.number_format($refundAmount, 2).' was recorded.';
        }
        $message .= ' Updated order total: '.$order->currency.' '.number_format((float) $order->grand_total, 2).'.';

        $this->send(
            $order,
            'order_items_cancelled',
            'Order items updated',
            $message,
            $this->channels('orders', 'cancelled'),
        );
    }

    public function paymentSubmitted(EcommerceOrder $order): void
    {
        $this->send(
            $order,
            'order_payment_submitted',
            'Payment details received',
            "We received payment details for order {$order->order_number}. They are waiting for verification.",
            $this->channels('payments', 'details_submitted_customer'),
        );
        $this->sendTeam(
            $order,
            'payment_details_submitted',
            'Payment details need review',
            "Payment details were submitted for order {$order->order_number}.",
            'ecommerce-orders-payment',
            $this->channels('payments', 'details_submitted_team'),
        );
    }

    public function fulfillmentChanged(EcommerceOrder $order, string $shipmentNumber, string $status): void
    {
        $label = str($status)->replace('_', ' ')->title();
        [$title, $message] = match ($status) {
            'shipped' => ['Your order is on the way', "Order {$order->order_number} has been shipped (shipment {$shipmentNumber})."],
            'delivered' => ['Your order was delivered', "Order {$order->order_number} was delivered. Thank you for shopping with us."],
            default => ["Shipment {$label}", "Shipment {$shipmentNumber} for order {$order->order_number} is now {$label}."],
        };
        $this->send(
            $order,
            'fulfillment_changed',
            $title,
            $message,
            $this->channels('fulfillment', $status),
            ['summary' => ['shipment_number' => $shipmentNumber]],
        );
    }

    public function onlinePaymentNeedsAttention(EcommerceOrder $order, string $message): void
    {
        $this->sendTeam(
            $order,
            'online_payment_attention',
            'Online payment needs attention',
            $message,
            'ecommerce-orders-payment',
            $this->channels('payments', 'online_attention_team'),
        );
    }

    public function paymentVerified(EcommerceOrder $order): void
    {
        $this->send($order, 'order_payment_verified', 'Payment verified',
            "Payment for order {$order->order_number} has been verified.",
            $this->channels('payments', 'verified'));
    }

    public function paymentRejected(EcommerceOrder $order): void
    {
        $reason = data_get($order->metadata, 'payment_submission.review_reason');
        $message = "Payment details for order {$order->order_number} could not be verified.";
        $this->send($order, 'order_payment_rejected', 'Payment needs attention',
            $reason ? $message.' Reason: '.$reason : $message,
            $this->channels('payments', 'rejected'));
    }

    public function paymentReceived(
        EcommerceOrder $order,
        float $amount,
        string $currency,
        string $paymentNumber,
    ): void {
        $formattedAmount = $currency.' '.number_format($amount, 2);
        $this->send(
            $order,
            'order_payment_received',
            'Payment received',
            "We received {$formattedAmount} for order {$order->order_number}. Receipt: {$paymentNumber}.",
            $this->channels('payments', 'received'),
            ['sms_message' => "Payment {$formattedAmount} received for {$order->order_number}."],
        );
    }

    public function paymentCancelled(EcommerceOrder $order, string $paymentNumber): void
    {
        $this->send(
            $order,
            'order_payment_cancelled',
            'Payment record cancelled',
            "Payment {$paymentNumber} for order {$order->order_number} was cancelled. Your order balance has been updated.",
            $this->channels('payments', 'cancelled'),
        );
    }

    public function paymentRefunded(
        EcommerceOrder $order,
        float $amount,
        string $currency,
        string $refundNumber,
        string $destination = 'original_payment',
    ): void {
        $formattedAmount = $currency.' '.number_format($amount, 2);
        $destinationText = $destination === 'store_credit'
            ? ' It is now available in your Store Credit.'
            : '';
        $this->send(
            $order,
            'order_payment_refunded',
            'Refund recorded',
            "A {$formattedAmount} refund was recorded for order {$order->order_number}. Receipt: {$refundNumber}.{$destinationText}",
            $this->channels('payments', 'refunded'),
            ['sms_message' => "Refund {$formattedAmount} recorded for {$order->order_number}.{$destinationText}"],
        );
    }

    public function returnChanged(
        EcommerceOrder $order,
        string $returnNumber,
        string $status,
        ?string $notificationEvent = null,
    ): void {
        $label = str($status)->replace('_', ' ')->title();
        $message = $status === 'requested'
            ? "Return request {$returnNumber} for order {$order->order_number} has been received."
            : "Return {$returnNumber} for order {$order->order_number} is now {$label}.";

        $event = $notificationEvent ?: $status;
        $this->send(
            $order,
            'return_status_changed',
            "Return {$label}",
            $message,
            $this->channels('returns', $event),
            [
                'return_number' => $returnNumber,
                'return_status' => $label,
                'sms_message' => "Return {$returnNumber} for order {$order->order_number}: {$label}.",
            ],
        );
    }

    public function returnRequestedByCustomer(EcommerceOrder $order, string $returnNumber): void
    {
        try {
            $recipientIds = User::query()
                ->where('status', 'active')
                ->whereHas('roles', fn ($query) => $query
                    ->where('is_active', true)
                    ->where(fn ($roles) => $roles
                        ->where('slug', 'super-admin')
                        ->orWhereHas('permissions', fn ($permissions) => $permissions
                            ->where('permission_key', 'ecommerce-orders-returns')
                            ->where('status', true))))
                ->pluck('id')
                ->when($order->assigned_to, fn ($ids) => $ids->push($order->assigned_to))
                ->unique()
                ->values()
                ->all();

            if ($recipientIds === []) {
                return;
            }

            $adminRoute = '/admin/ecommerce/orders/'.$order->id.'#returns';
            $adminUrl = url($adminRoute);
            $title = 'New return request';
            $message = "{$order->customer_name} requested return {$returnNumber} for order {$order->order_number}.";

            $this->notifications->send(
                type: 'ecommerce_return_requested',
                title: $title,
                message: $message,
                recipientIds: $recipientIds,
                notifiable: $order,
                data: [
                    'order_id' => $order->id,
                    'order_number' => $order->order_number,
                    'return_number' => $returnNumber,
                    'route' => $adminRoute,
                    'url' => $adminRoute,
                    'action_url' => $adminRoute,
                    'email_subject' => $title.' - '.$returnNumber,
                    'email_template_key' => 'ecommerce.return_update',
                    'email_template' => 'emails.ecommerce-return-update',
                    'email_template_data' => [
                        ...EmailBrand::details(),
                        'title' => $title,
                        'message' => $message,
                        'recipientName' => 'Team',
                        'orderNumber' => $order->order_number,
                        'returnNumber' => $returnNumber,
                        'statusLabel' => 'Requested',
                        'actionUrl' => $adminUrl,
                        'actionLabel' => 'Review return',
                    ],
                    'sms_message' => "New return {$returnNumber} for order {$order->order_number}. Review: {$adminUrl}",
                    'notification_usage' => 'transactional',
                ],
                channels: $this->channels('returns', 'new_customer_request'),
                panel: 'admin',
                idempotencyKey: "ecommerce:return-requested:{$returnNumber}",
            );
        } catch (Throwable $exception) {
            Log::warning('Ecommerce admin return notification failed.', [
                'order_id' => $order->id,
                'return_number' => $returnNumber,
                'error' => $exception->getMessage(),
            ]);
        }
    }

    public function staffAssigned(EcommerceOrder $order, User $staff, ?int $assignedBy = null): void
    {
        $this->sendTeamNotification(
            $order,
            [$staff->id],
            'order_assigned',
            'Order assigned to you',
            "{$order->order_number} has been assigned to you.",
            $this->channels('fulfillment', 'staff_assigned'),
            $assignedBy,
        );
    }

    private function send(
        EcommerceOrder $order,
        string $event,
        string $title,
        string $message,
        ?array $preferredChannels = null,
        array $extraData = [],
    ): void {
        try {
            $order->loadMissing('customer.portalUser');
            $userId = $order->customer?->portal_user_id;
            $email = $order->customer_email ?: $order->customer?->email;
            $phone = $order->customer_phone ?: $order->customer?->phone;
            $channels = $preferredChannels ?: ($email ? ['database', 'email'] : ['database']);
            if (! $email) {
                $channels = array_values(array_diff($channels, ['email']));
            }
            if (! $phone) {
                $channels = array_values(array_diff($channels, ['sms']));
            }
            if (! $userId) {
                $channels = array_values(array_diff($channels, ['database']));
            }
            if ($channels === []) {
                return;
            }

            $brand = EmailBrand::details();
            $returnNumber = $extraData['return_number'] ?? null;
            // The order summary costs a few queries, so it is built only when an email goes out.
            $summary = in_array('email', $channels, true) && ! $returnNumber
                ? OrderEmailSummary::for(
                    $order,
                    withPaymentInstructions: (bool) data_get($extraData, 'summary.payment_instructions', false),
                    shipmentNumber: data_get($extraData, 'summary.shipment_number'),
                )
                : null;
            $smsText = trim((string) ($extraData['sms_message'] ?? $message));
            $trackingUrl = data_get($summary, 'shipment.trackingUrl');
            if ($trackingUrl) {
                $smsText .= ' Track: '.$trackingUrl;
            }

            $orderUrl = $userId ? url('/account/orders/'.$order->id) : url('/');
            $orderRoute = $userId ? '/account/orders/'.$order->id : '/';
            $emailView = $returnNumber
                ? 'emails.ecommerce-return-update'
                : 'emails.ecommerce-order-update';
            $emailData = [
                ...$brand,
                'summary' => $summary,
                'title' => $title,
                'message' => $message,
                'customerName' => $order->customer_name ?: 'Customer',
                'recipientName' => $order->customer_name ?: 'Customer',
                'orderNumber' => $order->order_number,
                'orderUrl' => $orderUrl,
                'returnNumber' => $returnNumber,
                'statusLabel' => $extraData['return_status'] ?? null,
                'actionUrl' => $orderUrl,
                'actionLabel' => $returnNumber ? 'View return details' : 'View order',
            ];

            $this->notifications->send(
                type: 'ecommerce_'.$event,
                title: $title,
                message: $message,
                recipientIds: $userId,
                notifiable: $order,
                data: [
                    'order_id' => $order->id,
                    'order_number' => $order->order_number,
                    'route' => $userId ? $orderRoute : null,
                    'url' => $userId ? $orderRoute : null,
                    'action_url' => $orderRoute,
                    'email_to' => $email,
                    'sms_to' => $phone,
                    'email_subject' => $title.' - '.$order->order_number,
                    'email_template_key' => $returnNumber
                        ? 'ecommerce.return_update'
                        : 'ecommerce.order_update',
                    'email_template' => $emailView,
                    'email_template_data' => $emailData,
                    'sms_message' => trim(($brand['siteName'] ?? '').': '.$smsText, ': '),
                    'notification_usage' => 'transactional',
                ],
                channels: $channels,
                panel: 'customer',
                idempotencyKey: "ecommerce:{$event}:{$order->id}:".sha1($message.(string) data_get($order->metadata, 'payment_submission.submitted_at')),
            );
        } catch (Throwable $exception) {
            Log::warning('Ecommerce customer notification failed.', [
                'order_id' => $order->id,
                'event' => $event,
                'error' => $exception->getMessage(),
            ]);
        }
    }

    private function sendTeam(
        EcommerceOrder $order,
        string $event,
        string $title,
        string $message,
        string $permission,
        array $channels,
    ): void {
        $recipientIds = User::query()
            ->where('status', 'active')
            ->whereHas('roles', fn ($query) => $query
                ->where('is_active', true)
                ->where(fn ($roles) => $roles
                    ->where('slug', 'super-admin')
                    ->orWhereHas('permissions', fn ($permissions) => $permissions
                        ->where('permission_key', $permission)
                        ->where('status', true))))
            ->pluck('id')
            ->when($order->assigned_to, fn ($ids) => $ids->push($order->assigned_to))
            ->unique()
            ->values()
            ->all();

        $this->sendTeamNotification($order, $recipientIds, $event, $title, $message, $channels);
    }

    private function sendTeamNotification(
        EcommerceOrder $order,
        array $recipientIds,
        string $event,
        string $title,
        string $message,
        array $channels,
        ?int $createdBy = null,
    ): void {
        if ($recipientIds === []) {
            return;
        }

        try {
            $tab = str_contains($event, 'payment') ? 'payments' : null;
            $adminRoute = '/admin/ecommerce/orders/'.$order->id.($tab ? '#'.$tab : '');
            $adminUrl = url($adminRoute);
            $this->notifications->send(
                type: 'ecommerce_'.$event,
                title: $title,
                message: $message,
                recipientIds: $recipientIds,
                notifiable: $order,
                data: [
                    'order_id' => $order->id,
                    'order_number' => $order->order_number,
                    'route' => $adminRoute,
                    'url' => $adminRoute,
                    'action_url' => $adminRoute,
                    'email_subject' => $title.' - '.$order->order_number,
                    'email_template_key' => 'ecommerce.order_update',
                    'email_template' => 'emails.ecommerce-order-update',
                    'email_template_data' => [
                        ...EmailBrand::details(),
                        'title' => $title,
                        'message' => $message,
                        'customerName' => 'Team',
                        'orderNumber' => $order->order_number,
                        'orderUrl' => $adminUrl,
                    ],
                    'sms_message' => "{$title}: {$order->order_number}. {$adminUrl}",
                    'notification_usage' => 'transactional',
                ],
                channels: $channels,
                createdBy: $createdBy,
                panel: 'admin',
                idempotencyKey: "ecommerce:{$event}:{$order->id}:".sha1($message.(string) $order->updated_at?->getTimestamp()),
            );
        } catch (Throwable $exception) {
            Log::warning('Ecommerce team notification failed.', [
                'order_id' => $order->id,
                'event' => $event,
                'error' => $exception->getMessage(),
            ]);
        }
    }

    private function channels(string $section, string $event): array
    {
        return $this->notificationSettings->channelsForEvent('ecommerce', $section, $event);
    }
}
