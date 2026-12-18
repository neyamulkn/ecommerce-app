<?php

namespace Modules\OffersPromotions\Services;

use App\Models\Customer;
use App\Services\CustomerAudienceService;
use Modules\Ecommerce\Models\EcommerceOrder;
use Modules\OffersPromotions\Models\Offer;

class OfferEligibilityService
{
    private array $customerMatches = [];

    private array $firstOrderMatches = [];

    public function __construct(private readonly CustomerAudienceService $audiences) {}

    public function isActive(Offer $offer): bool
    {
        $now = now();

        return $offer->status === 'active'
            && $offer->starts_at?->lte($now)
            && (! $offer->ends_at || $offer->ends_at->gt($now));
    }

    public function customerEligible(Offer $offer, ?Customer $customer, array $targets): bool
    {
        $customerRules = data_get($offer->eligibility_rules, 'customer', []);
        if (($customerRules['first_order'] ?? false) === true) {
            if (! $customer || ! $this->isFirstOrder($customer)) {
                return false;
            }
            unset($customerRules['first_order']);
        }

        if ($offer->customer_scope === 'everyone') {
            return true;
        }
        if (! $customer) {
            return false;
        }

        $key = $offer->id.':'.$customer->id;

        return $this->customerMatches[$key] ??= match ($offer->customer_scope) {
            'registered' => true,
            'customers' => in_array((int) $customer->id, $targets['customer_ids'] ?? [], true),
            'audiences' => $this->audiences->customerMatchesAny($targets['audience_ids'] ?? [], $customer),
            'custom' => $this->audiences->customerQuery($customerRules)
                ->whereKey($customer->id)->exists(),
            default => false,
        };
    }

    public function checkoutEligible(Offer $offer, ?string $paymentMethod): bool
    {
        $methods = collect(data_get($offer->eligibility_rules, 'checkout.payment_method_keys', []))
            ->filter()->map(fn ($method): string => (string) $method)->all();

        return $methods === [] || ($paymentMethod !== null && in_array($paymentMethod, $methods, true));
    }

    private function isFirstOrder(Customer $customer): bool
    {
        return $this->firstOrderMatches[$customer->id] ??= ! EcommerceOrder::query()
            ->where('customer_id', $customer->id)
            ->where('order_status', '!=', 'cancelled')
            ->exists();
    }
}
