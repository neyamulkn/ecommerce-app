<?php

namespace Addons\SellerSubscriptions\Services;

use Addons\SellerSubscriptions\Models\SellerSubscription;
use Addons\SellerSubscriptions\Models\SellerSubscriptionPlan;
use App\Models\User;
use App\Services\CurrencyService;
use Carbon\CarbonImmutable;
use Illuminate\Contracts\Pagination\CursorPaginator;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use Modules\MultiVendor\Models\Seller;

class SellerSubscriptionService
{
    public function __construct(
        private readonly CurrencyService $currencies,
        private readonly SellerSubscriptionFeatureRegistry $features,
        private readonly SellerSubscriptionEntitlementResolver $entitlements,
    ) {}

    public function plans(array $filters): CursorPaginator
    {
        $search = trim((string) ($filters['search'] ?? ''));

        return SellerSubscriptionPlan::query()
            ->with('entitlements:id,plan_id,feature_key,value_type,value')
            ->withCount(['subscriptions as active_subscriptions_count' => fn (Builder $query) => $query->whereIn('status', ['trialing', 'active'])])
            ->when($search !== '', fn (Builder $query) => $query->where('name', 'like', "%{$search}%"))
            ->when(filled($filters['status'] ?? null), fn (Builder $query) => $query->where('status', $filters['status']))
            ->orderBy('sort_order')
            ->orderBy('id')
            ->cursorPaginate(min(50, max(5, (int) ($filters['per_page'] ?? 20))));
    }

    public function subscriptions(array $filters): CursorPaginator
    {
        $search = trim((string) ($filters['search'] ?? ''));

        return SellerSubscription::query()
            ->with(['seller:id,display_name', 'plan:id,name,billing_interval,commission_behavior,commission_value'])
            ->when($search !== '', fn (Builder $query) => $query->whereHas('seller', fn (Builder $seller) => $seller->where('display_name', 'like', "%{$search}%")))
            ->when(filled($filters['status'] ?? null), fn (Builder $query) => $query->where('status', $filters['status']))
            ->when(filled($filters['plan_id'] ?? null), fn (Builder $query) => $query->where('plan_id', $filters['plan_id']))
            ->when(filled($filters['seller_id'] ?? null), fn (Builder $query) => $query->where('seller_id', $filters['seller_id']))
            ->orderByDesc('id')
            ->cursorPaginate(min(50, max(5, (int) ($filters['per_page'] ?? 20))));
    }

    public function savePlan(array $data, User $actor, ?SellerSubscriptionPlan $plan = null): SellerSubscriptionPlan
    {
        return DB::transaction(function () use ($data, $actor, $plan): SellerSubscriptionPlan {
            $plan ??= new SellerSubscriptionPlan(['created_by' => $actor->id]);
            $plan->fill([
                'name' => trim($data['name']),
                'slug' => $this->uniqueSlug($data['name'], $plan),
                'description' => filled($data['description'] ?? null) ? trim($data['description']) : null,
                'billing_interval' => $data['billing_interval'],
                'price' => round((float) $data['price'], 2),
                'currency' => $this->currencies->defaultCode(),
                'commission_behavior' => $data['commission_behavior'],
                'commission_value' => in_array($data['commission_behavior'], ['override', 'discount'], true)
                    ? round((float) $data['commission_value'], 4)
                    : null,
                'trial_days' => (int) $data['trial_days'],
                'status' => $data['status'],
                'sort_order' => (int) $data['sort_order'],
                'updated_by' => $actor->id,
            ])->save();

            $plan->entitlements()->delete();
            $plan->entitlements()->createMany(
                $this->features->normalize($data['entitlements'] ?? []),
            );
            $this->entitlements->forgetPlan($plan->id);

            return $plan->refresh()->load('entitlements');
        });
    }

    public function deletePlan(SellerSubscriptionPlan $plan): void
    {
        if ($plan->subscriptions()->exists()) {
            throw ValidationException::withMessages([
                'plan' => 'This plan has subscription history. Set it inactive instead of deleting it.',
            ]);
        }

        $plan->delete();
    }

    public function assign(array $data, User $actor): SellerSubscription
    {
        return DB::transaction(function () use ($data, $actor): SellerSubscription {
            Seller::query()->whereKey($data['seller_id'])->lockForUpdate()->firstOrFail();
            $plan = SellerSubscriptionPlan::query()->where('status', 'active')->findOrFail($data['plan_id']);
            $now = CarbonImmutable::now();

            SellerSubscription::query()
                ->where('seller_id', $data['seller_id'])
                ->whereIn('status', ['trialing', 'active'])
                ->update([
                    'status' => 'cancelled',
                    'cancelled_at' => $now,
                    'ends_at' => $now,
                    'updated_by' => $actor->id,
                    'updated_at' => $now,
                ]);

            $periodEnd = match ($plan->billing_interval) {
                'monthly' => $now->addMonthNoOverflow(),
                'yearly' => $now->addYearNoOverflow(),
                default => null,
            };

            $subscription = SellerSubscription::query()->create([
                'seller_id' => $data['seller_id'],
                'plan_id' => $plan->id,
                // A trial is still an active subscription. Keeping one runtime
                // status avoids requiring a scheduler merely to unlock benefits
                // when the informational trial period ends.
                'status' => 'active',
                'starts_at' => $now,
                'trial_ends_at' => $plan->trial_days > 0 ? $now->addDays($plan->trial_days) : null,
                'current_period_starts_at' => $now,
                'current_period_ends_at' => $periodEnd,
                'created_by' => $actor->id,
                'updated_by' => $actor->id,
            ])->load(['seller:id,display_name', 'plan:id,name,billing_interval,commission_behavior,commission_value']);
            $this->entitlements->forgetSeller((int) $data['seller_id']);

            return $subscription;
        });
    }

    public function cancel(SellerSubscription $subscription, User $actor): SellerSubscription
    {
        return DB::transaction(function () use ($subscription, $actor): SellerSubscription {
            $subscription = SellerSubscription::query()->lockForUpdate()->findOrFail($subscription->id);
            if (! in_array($subscription->status, ['trialing', 'active'], true)) {
                throw ValidationException::withMessages(['subscription' => 'Only a current subscription can be cancelled.']);
            }

            $subscription->update([
                'status' => 'cancelled',
                'cancelled_at' => now(),
                'ends_at' => now(),
                'updated_by' => $actor->id,
            ]);
            $this->entitlements->forgetSeller((int) $subscription->seller_id);

            return $subscription->load(['seller:id,display_name', 'plan:id,name,billing_interval,commission_behavior,commission_value']);
        });
    }

    public function sellerOptions(string $search = '', ?int $selectedId = null): array
    {
        return Seller::query()
            ->where('status', 'active')
            ->when($search !== '', fn (Builder $query) => $query->where('display_name', 'like', "%{$search}%"))
            ->when($selectedId && $search === '', fn (Builder $query) => $query->whereKey($selectedId))
            ->orderBy('display_name')
            ->limit(20)
            ->get(['id', 'display_name', 'contact_email'])
            ->map(fn (Seller $seller): array => [
                'id' => $seller->id,
                'name' => $seller->display_name,
                'description' => $seller->contact_email,
            ])
            ->all();
    }

    public function planOptions(): array
    {
        return SellerSubscriptionPlan::query()
            ->where('status', 'active')
            ->orderBy('sort_order')
            ->orderBy('name')
            ->get(['id', 'name', 'billing_interval', 'price', 'currency'])
            ->all();
    }

    private function uniqueSlug(string $name, SellerSubscriptionPlan $plan): string
    {
        $base = Str::slug($name) ?: 'plan';
        $slug = $base;
        $suffix = 2;

        $exists = fn (string $candidate): bool => SellerSubscriptionPlan::withTrashed()
            ->where('slug', $candidate)
            ->when($plan->exists, fn (Builder $query) => $query->whereKeyNot($plan->id))
            ->exists();

        while ($exists($slug)) {
            $slug = "{$base}-{$suffix}";
            $suffix++;
        }

        return $slug;
    }
}
