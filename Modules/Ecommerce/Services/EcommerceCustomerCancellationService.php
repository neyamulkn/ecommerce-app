<?php

namespace Modules\Ecommerce\Services;

use Illuminate\Validation\ValidationException;
use Modules\Ecommerce\Models\EcommerceOrder;

class EcommerceCustomerCancellationService
{
    public function __construct(
        private readonly EcommerceOrderPolicyService $policies,
        private readonly EcommerceOrderLifecycleService $lifecycle,
        private readonly EcommerceOrderNotifier $notifier,
    ) {}

    public function cancel(EcommerceOrder $order, string $reason, int $userId): EcommerceOrder
    {
        $eligibility = $this->policies->customerCancellation($order);
        if (! $eligibility['can_cancel']) {
            throw ValidationException::withMessages([
                'order' => $eligibility['reason'],
            ]);
        }

        $order = $this->lifecycle->transition(
            $order,
            'cancelled',
            $userId,
            'customer',
            trim($reason),
        );

        $this->notifier->cancelledByCustomer($order, trim($reason));

        return $order;
    }
}
