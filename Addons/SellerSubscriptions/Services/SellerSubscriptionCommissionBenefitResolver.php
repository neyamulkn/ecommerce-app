<?php

namespace Addons\SellerSubscriptions\Services;

use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Modules\MultiVendor\Contracts\SellerCommissionBenefitResolver;
use Modules\MultiVendor\Data\SellerCommissionBenefit;

class SellerSubscriptionCommissionBenefitResolver implements SellerCommissionBenefitResolver
{
    public function forSellers(Collection $sellerIds): Collection
    {
        $ids = $sellerIds->filter()->map(fn ($id): int => (int) $id)->unique()->values();
        if ($ids->isEmpty()) {
            return collect();
        }

        $now = now();

        return DB::table('seller_subscriptions as subscriptions')
            ->join('seller_subscription_plans as plans', 'plans.id', '=', 'subscriptions.plan_id')
            ->whereIn('subscriptions.seller_id', $ids)
            ->whereIn('subscriptions.status', ['trialing', 'active'])
            ->where('subscriptions.starts_at', '<=', $now)
            ->where(fn ($query) => $query->whereNull('subscriptions.ends_at')->orWhere('subscriptions.ends_at', '>', $now))
            ->where(fn ($query) => $query->whereNull('subscriptions.current_period_ends_at')->orWhere('subscriptions.current_period_ends_at', '>', $now))
            ->where('plans.status', 'active')
            ->whereNull('plans.deleted_at')
            ->orderByDesc('subscriptions.id')
            ->get([
                'subscriptions.id',
                'subscriptions.seller_id',
                'plans.commission_behavior',
                'plans.commission_value',
            ])
            ->unique('seller_id')
            ->mapWithKeys(fn (object $subscription): array => [
                (int) $subscription->seller_id => new SellerCommissionBenefit(
                    behavior: (string) $subscription->commission_behavior,
                    value: $subscription->commission_value !== null ? (float) $subscription->commission_value : null,
                    sourceType: 'seller_subscription',
                    sourceId: (int) $subscription->id,
                ),
            ]);
    }
}
