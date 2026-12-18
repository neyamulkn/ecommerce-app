<?php

namespace Addons\SellerSubscriptions\Services;

use Carbon\CarbonImmutable;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Modules\MultiVendor\Contracts\SellerEntitlementResolver;

class SellerSubscriptionEntitlementResolver implements SellerEntitlementResolver
{
    private const CACHE_TTL_SECONDS = 300;

    public function forSellers(Collection $sellerIds): Collection
    {
        $ids = $sellerIds->filter()->map(fn ($id): int => (int) $id)->unique()->values();
        if ($ids->isEmpty()) {
            return collect();
        }

        $cacheKeys = $ids->mapWithKeys(fn (int $sellerId): array => [
            $sellerId => $this->cacheKey($sellerId),
        ]);
        $cached = Cache::many($cacheKeys->values()->all());
        $resolved = collect();
        $missing = collect();

        foreach ($cacheKeys as $sellerId => $cacheKey) {
            if (array_key_exists($cacheKey, $cached) && is_array($cached[$cacheKey])) {
                $resolved->put((int) $sellerId, $cached[$cacheKey]);
            } else {
                $missing->push((int) $sellerId);
            }
        }

        if ($missing->isEmpty()) {
            return $resolved;
        }

        $now = now();
        $rows = DB::table('seller_subscriptions as subscriptions')
            ->join('seller_subscription_plans as plans', 'plans.id', '=', 'subscriptions.plan_id')
            ->leftJoin('seller_subscription_plan_entitlements as entitlements', 'entitlements.plan_id', '=', 'plans.id')
            ->whereIn('subscriptions.seller_id', $missing)
            ->whereIn('subscriptions.status', ['trialing', 'active'])
            ->where('subscriptions.starts_at', '<=', $now)
            ->where(fn ($query) => $query->whereNull('subscriptions.ends_at')->orWhere('subscriptions.ends_at', '>', $now))
            ->where(fn ($query) => $query->whereNull('subscriptions.current_period_ends_at')->orWhere('subscriptions.current_period_ends_at', '>', $now))
            ->where('plans.status', 'active')
            ->whereNull('plans.deleted_at')
            ->orderByDesc('subscriptions.id')
            ->orderBy('entitlements.id')
            ->get([
                'subscriptions.id as subscription_id',
                'subscriptions.seller_id',
                'subscriptions.current_period_ends_at',
                'subscriptions.ends_at',
                'entitlements.feature_key',
                'entitlements.value_type',
                'entitlements.value',
            ])
            ->groupBy('seller_id');

        foreach ($missing as $sellerId) {
            $sellerRows = $rows->get($sellerId, collect());
            $subscriptionId = $sellerRows->first()?->subscription_id;
            $values = $sellerRows
                ->filter(fn (object $row): bool => $row->subscription_id === $subscriptionId && $row->feature_key !== null)
                ->mapWithKeys(fn (object $row): array => [
                    $row->feature_key => $this->typedValue($row->value_type, $row->value),
                ])
                ->all();

            $resolved->put($sellerId, $values);
            Cache::put(
                $this->cacheKey($sellerId),
                $values,
                $this->cacheTtl($sellerRows->first()),
            );
        }

        return $resolved;
    }

    public function forgetSeller(int $sellerId): void
    {
        Cache::forget($this->cacheKey($sellerId));
    }

    public function forgetPlan(int $planId): void
    {
        DB::table('seller_subscriptions')
            ->where('plan_id', $planId)
            ->select(['id', 'seller_id'])
            ->orderBy('id')
            ->chunkById(500, function ($subscriptions): void {
                foreach ($subscriptions as $subscription) {
                    $this->forgetSeller((int) $subscription->seller_id);
                }
            });
    }

    private function typedValue(string $type, ?string $value): bool|int|string|null
    {
        return match ($type) {
            'boolean' => filter_var($value, FILTER_VALIDATE_BOOL),
            'integer' => $value !== null ? (int) $value : null,
            default => $value,
        };
    }

    private function cacheKey(int $sellerId): string
    {
        return "seller-subscription-entitlements:{$sellerId}";
    }

    private function cacheTtl(?object $subscription): int
    {
        if ($subscription === null) {
            return self::CACHE_TTL_SECONDS;
        }

        $remaining = collect([
            $subscription->current_period_ends_at,
            $subscription->ends_at,
        ])->filter()->map(fn (string $date): int => (int) now()->diffInSeconds(
            CarbonImmutable::parse($date),
            false,
        ))->filter(fn (int $seconds): bool => $seconds > 0)->min();

        return max(1, min(self::CACHE_TTL_SECONDS, $remaining ?: self::CACHE_TTL_SECONDS));
    }
}
