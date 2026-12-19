<?php

namespace Modules\Ecommerce\Services;

use App\Models\Customer;
use Modules\Ecommerce\Models\EcommerceOrder;

class EcommerceOrderApprovalService
{
    public function __construct(private readonly EcommerceSettingsService $settings) {}

    public function initialStatus(?Customer $customer, float $orderTotal): string
    {
        if (! $this->automationEnabled() || $this->requiresManualReview($customer, $orderTotal)) {
            return 'pending';
        }

        if (! $customer || ! $this->settings->value('order_approval.auto_confirm_returning_customers', false)) {
            return 'pending';
        }

        $requiredOrders = max(
            1,
            (int) $this->settings->value('order_approval.completed_orders_required', 1),
        );

        $completedOrders = EcommerceOrder::query()
            ->where('customer_id', $customer->id)
            ->where('order_status', 'completed')
            ->limit($requiredOrders)
            ->count();

        return $completedOrders >= $requiredOrders ? 'confirmed' : 'pending';
    }

    public function shouldConfirmPaidOrder(EcommerceOrder $order): bool
    {
        if (! $this->automationEnabled()
            || ! $this->settings->value('payment_handling.auto_confirm_fully_paid_orders', false)
            || ! in_array($order->order_status, ['pending'], true)
            || data_get($order->metadata, 'online_payment.risky')) {
            return false;
        }

        return ! $this->requiresManualReview($order->customer, (float) $order->grand_total);
    }

    private function automationEnabled(): bool
    {
        return (bool) $this->settings->value('order_approval.automation_enabled', false);
    }

    private function requiresManualReview(?Customer $customer, float $orderTotal): bool
    {
        if (! $customer && $this->settings->value('order_approval.always_review_guest_orders', true)) {
            return true;
        }

        $reviewAbove = $this->settings->value('order_approval.review_orders_above');

        return $reviewAbove !== null
            && $reviewAbove !== ''
            && $orderTotal > (float) $reviewAbove;
    }
}
