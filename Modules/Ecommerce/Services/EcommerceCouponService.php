<?php

namespace Modules\Ecommerce\Services;

use App\Models\Customer;
use App\Services\CurrencyService;
use App\Services\CustomerAudienceService;
use App\Services\Discounts\Data\DiscountBenefit;
use App\Services\Discounts\Data\DiscountContext;
use App\Services\Discounts\Data\DiscountEligibility;
use App\Services\Discounts\DiscountEngine;
use App\Services\Discounts\ItemEligibilityEvaluator;
use Illuminate\Database\QueryException;
use Illuminate\Pagination\CursorPaginator;
use Illuminate\Pagination\LengthAwarePaginator;
use Illuminate\Support\Arr;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;
use Modules\Ecommerce\Models\EcommerceCoupon;
use Modules\Ecommerce\Models\EcommerceOrder;

class EcommerceCouponService
{
    public function __construct(
        private readonly CurrencyService $currencies,
        private readonly CustomerAudienceService $audiences,
        private readonly EcommerceCollectionService $collections,
        private readonly EcommerceTargetSearchService $targetSearch,
        private readonly DiscountEngine $discounts,
        private readonly ItemEligibilityEvaluator $eligibility,
    ) {}

    public function save(EcommerceCoupon $coupon, array $data): EcommerceCoupon
    {
        return DB::transaction(function () use ($coupon, $data): EcommerceCoupon {
            $conditions = $data['conditions'];
            $data['applies_to'] = $conditions['applies_to'];
            $data['customer_scope'] = $conditions['customer_scope'];
            $data['conditions'] = Arr::except($conditions, [
                'applies_to', 'customer_scope', 'product_ids', 'category_ids',
                'collection_ids', 'customer_ids', 'audience_ids',
                'excluded_product_ids', 'excluded_category_ids',
            ]);

            $coupon->fill($data);
            if (! $coupon->exists) {
                $coupon->currency = $this->currencies->defaultCode();
            }
            try {
                $coupon->save();
            } catch (QueryException $exception) {
                if ($this->isDuplicateCouponCode($exception)) {
                    throw ValidationException::withMessages([
                        'code' => 'This coupon code is already in use.',
                    ]);
                }

                throw $exception;
            }
            $this->syncTargets($coupon, $conditions);

            return $coupon->load('targets');
        });
    }

    public function updateStatus(EcommerceCoupon $coupon, bool $isActive): EcommerceCoupon
    {
        $coupon->update(['is_active' => $isActive]);

        return $coupon->refresh();
    }

    public function targetOptions(string $type, string $search, ?int $selected, array $selectedIds = []): array
    {
        $ids = $selected ? [$selected, ...$selectedIds] : $selectedIds;

        return $this->targetSearch->options($type, $search, $ids);
    }

    public function targetPage(array $data): CursorPaginator
    {
        return $this->targetSearch->records($data);
    }

    public function usagePage(
        EcommerceCoupon $coupon,
        array $filters = [],
        int $perPage = 15,
    ): LengthAwarePaginator {
        $paginator = DB::table('ecommerce_coupon_usages as usage')->join('ecommerce_orders as orders', 'orders.id', '=', 'usage.order_id')
            ->where('usage.coupon_id', $coupon->id)
            ->when(filled($filters['search'] ?? null), function ($query) use ($filters): void {
                $search = trim((string) $filters['search']);
                $query->where(fn ($query) => $query
                    ->where('orders.order_number', 'like', $search.'%')
                    ->orWhere('orders.customer_name', 'like', $search.'%')
                    ->orWhere('orders.customer_email', 'like', $search.'%')
                    ->orWhere('orders.customer_phone', 'like', $search.'%'));
            })
            ->when(
                ($filters['status'] ?? null) === 'applied',
                fn ($query) => $query->whereNull('usage.released_at'),
            )
            ->when(
                ($filters['status'] ?? null) === 'released',
                fn ($query) => $query->whereNotNull('usage.released_at'),
            )
            ->when(
                filled($filters['date_from'] ?? null),
                fn ($query) => $query->where(
                    'usage.created_at',
                    '>=',
                    Carbon::parse($filters['date_from'])->startOfDay(),
                ),
            )
            ->when(
                filled($filters['date_to'] ?? null),
                fn ($query) => $query->where(
                    'usage.created_at',
                    '<=',
                    Carbon::parse($filters['date_to'])->endOfDay(),
                ),
            )
            ->select(
                'usage.id',
                'usage.order_id',
                'usage.amount',
                'usage.created_at',
                'usage.released_at',
                'orders.order_number',
                'orders.customer_id',
                'orders.customer_name',
                'orders.customer_email',
                'orders.customer_phone',
                'orders.currency',
                'orders.subtotal',
                'orders.grand_total',
                'orders.metadata',
            )
            ->orderByDesc('usage.id')->paginate($perPage);

        $orderIds = $paginator->getCollection()->pluck('order_id')->map(fn ($id): int => (int) $id)->all();
        $productsByOrder = empty($orderIds)
            ? collect()
            : DB::table('ecommerce_order_items')
                ->whereIn('order_id', $orderIds)
                ->select('order_id', 'product_id', 'variant_id', 'product_name', 'sku', 'quantity', 'discount_total')
                ->orderBy('id')
                ->get()
                ->groupBy('order_id');

        $paginator->getCollection()->transform(function ($usage) use ($productsByOrder) {
            $metadata = is_array($usage->metadata)
                ? $usage->metadata
                : (json_decode((string) $usage->metadata, true) ?: []);
            $couponSnapshot = data_get($metadata, 'coupon', []);

            $usage->products = $productsByOrder->get($usage->order_id, collect())
                ->map(fn ($item): array => [
                    'product_id' => $item->product_id,
                    'variant_id' => $item->variant_id,
                    'name' => $item->product_name,
                    'sku' => $item->sku,
                    'quantity' => (int) $item->quantity,
                    'discount_amount' => $item->discount_total,
                ])
                ->values()
                ->all();
            $usage->coupon_type = data_get($couponSnapshot, 'type');
            $usage->applies_to = data_get($couponSnapshot, 'applies_to');
            $usage->shipping_discount = data_get($couponSnapshot, 'shipping_discount', 0);
            unset($usage->metadata);

            return $usage;
        });

        return $paginator;
    }

    public function usageSummary(EcommerceCoupon $coupon): array
    {
        $summary = DB::table('ecommerce_coupon_usages')
            ->where('coupon_id', $coupon->id)
            ->selectRaw('COUNT(*) as total_usages')
            ->selectRaw('SUM(CASE WHEN released_at IS NULL THEN 1 ELSE 0 END) as applied_usages')
            ->selectRaw('SUM(CASE WHEN released_at IS NOT NULL THEN 1 ELSE 0 END) as released_usages')
            ->selectRaw('COALESCE(SUM(CASE WHEN released_at IS NULL THEN amount ELSE 0 END), 0) as applied_discount')
            ->selectRaw('MAX(created_at) as last_used_at')
            ->first();

        return [
            'total_usages' => (int) $summary->total_usages,
            'applied_usages' => (int) $summary->applied_usages,
            'released_usages' => (int) $summary->released_usages,
            'applied_discount' => $summary->applied_discount,
            'last_used_at' => $summary->last_used_at,
        ];
    }

    public function calculate(?string $code, array $items, ?Customer $customer, string $currency, bool $lock = false): ?array
    {
        if (! filled($code)) {
            return null;
        }
        $coupon = EcommerceCoupon::query()->where('code', strtoupper(trim($code)))
            ->when($lock, fn ($query) => $query->lockForUpdate())->first();
        $reject = fn (string $message) => throw ValidationException::withMessages(['coupon' => $message]);
        if (! $coupon || ! $coupon->is_active) {
            $reject('This coupon is not available.');
        }
        if ($coupon->currency !== $currency) {
            $reject('This coupon is not available in this currency.');
        }
        if ($coupon->starts_at?->isFuture()) {
            $reject('This coupon has not started yet.');
        }
        if ($coupon->ends_at?->isPast()) {
            $reject('This coupon has expired.');
        }
        $itemProductIds = collect($items)->pluck('product_id')->filter()->map(fn ($id): int => (int) $id)->unique()->values()->all();
        $itemCategoryIds = collect($items)->flatMap(fn (array $item): array => $item['category_ids'] ?? [])->filter()->map(fn ($id): int => (int) $id)->unique()->values()->all();
        $conditions = $this->checkoutConditions($coupon, $itemProductIds, $itemCategoryIds, $customer?->id);
        $customerScope = $coupon->customer_scope;
        if ($customerScope === 'matching' && ! app(EcommerceCustomerEligibilityService::class)->matches($customer, [...($conditions['customer_rules'] ?? []), 'currency' => $currency])) {
            $reject($customer ? 'Your account does not meet this coupon’s customer conditions.' : 'Please log in to use this coupon.');
        }
        if ($customerScope === 'audiences' && (! $customer || ! $this->audiences->customerMatchesAny($conditions['audience_ids'], $customer))) {
            $reject($customer ? 'Your account is not part of an eligible customer audience.' : 'Please log in to use this coupon.');
        }
        if (! $customer && ($coupon->uses_per_customer || $customerScope !== 'all' || ! empty($conditions['first_order_only']))) {
            $reject('Please log in to use this coupon.');
        }
        $selectedCustomers = array_fill_keys($conditions['customer_ids'] ?? [], true);
        if ($customerScope === 'selected' && ! isset($selectedCustomers[$customer?->id])) {
            $reject('This coupon is not available for your account.');
        }
        if ($lock && $customer && ! empty($conditions['first_order_only'])) {
            Customer::query()->whereKey($customer->id)->lockForUpdate()->firstOrFail();
        }
        if (! empty($conditions['first_order_only'])) {
            $previousOrders = EcommerceOrder::query()->where('customer_id', $customer->id)->where('order_status', '!=', 'cancelled');
            $hasPreviousOrder = $lock ? $previousOrders->lockForUpdate()->first(['id']) !== null : $previousOrders->exists();
            if ($hasPreviousOrder) {
                $reject('This coupon is for your first order only.');
            }
        }
        $usageCounts = DB::table('ecommerce_coupon_usages')
            ->where('coupon_id', $coupon->id)
            ->whereNull('released_at')
            ->selectRaw('COUNT(*) as total_count')
            ->when(
                $coupon->uses_per_customer && $customer,
                fn ($query) => $query->selectRaw(
                    'SUM(CASE WHEN customer_id = ? THEN 1 ELSE 0 END) as customer_count',
                    [$customer->id],
                ),
            )
            ->first();
        if ($coupon->usage_limit && (int) $usageCounts->total_count >= $coupon->usage_limit) {
            $reject('This coupon has reached its total usage limit.');
        }
        if ($coupon->uses_per_customer && (int) ($usageCounts->customer_count ?? 0) >= $coupon->uses_per_customer) {
            $reject('You have reached the usage limit for this coupon.');
        }
        $collectionProductIds = ($coupon->applies_to === 'collections')
            ? $this->collections->matchingProductIds($conditions['collection_ids'], $itemProductIds)
            : [];
        $eligibleItems = $this->eligibility->eligibleItems($items, new DiscountEligibility(
            scope: $conditions['applies_to'] ?? 'all',
            productIds: $conditions['product_ids'] ?? [],
            categoryIds: $conditions['category_ids'] ?? [],
            collectionProductIds: $collectionProductIds,
            excludedProductIds: $conditions['excluded_product_ids'] ?? [],
            excludedCategoryIds: $conditions['excluded_category_ids'] ?? [],
            allowSaleItems: $conditions['allow_sale_products'] ?? true,
            allowOfferItems: true,
            itemAllowedKey: 'coupon_allowed',
        ));
        $eligibleContext = new DiscountContext($eligibleItems, $currency);
        $base = $eligibleContext->subtotalInMinorUnits();
        if ($base <= 0) {
            $reject('No items in this checkout qualify for this coupon.');
        }
        if ($base < (int) round((float) $coupon->minimum_purchase * 100)) {
            $reject('The qualifying subtotal is below this coupon’s minimum purchase.');
        }
        $result = $this->discounts->calculate(
            $eligibleContext,
            new DiscountBenefit(
                type: $coupon->type,
                value: (float) $coupon->value,
                maximumDiscount: $coupon->maximum_discount !== null
                    ? (float) $coupon->maximum_discount
                    : null,
            ),
        );
        if (! $result->hasBenefit()) {
            $reject('This coupon does not provide a discount for this checkout.');
        }

        return [
            'id' => $coupon->id, 'code' => $coupon->code, 'name' => $coupon->name,
            'type' => $coupon->type, 'currency' => $coupon->currency,
            'value' => $coupon->value, 'minimum_purchase' => $coupon->minimum_purchase,
            'maximum_discount' => $coupon->maximum_discount,
            ...$result->toArray(),
            'applies_to' => $coupon->applies_to,
            'customer_scope' => $coupon->customer_scope,
        ];
    }

    public function consume(EcommerceOrder $order, array $coupon): void
    {
        DB::table('ecommerce_coupon_usages')->insert([
            'coupon_id' => $coupon['id'], 'order_id' => $order->id, 'customer_id' => $order->customer_id,
            'amount' => $coupon['discount_total'] + $coupon['shipping_discount'],
            'created_at' => now(), 'updated_at' => now(),
        ]);
    }

    public function release(EcommerceOrder $order): void
    {
        $id = data_get($order->metadata, 'coupon.id');
        if ($id) {
            EcommerceCoupon::withTrashed()->whereKey($id)->lockForUpdate()->first();
            DB::table('ecommerce_coupon_usages')->where('order_id', $order->id)->whereNull('released_at')
                ->update(['released_at' => now(), 'updated_at' => now()]);
        }
    }

    private function syncTargets(EcommerceCoupon $coupon, array $conditions): void
    {
        $groups = [
            ['product', $conditions['applies_to'] === 'products' ? ($conditions['product_ids'] ?? []) : [], false],
            ['category', $conditions['applies_to'] === 'categories' ? ($conditions['category_ids'] ?? []) : [], false],
            ['collection', $conditions['applies_to'] === 'collections' ? ($conditions['collection_ids'] ?? []) : [], false],
            ['customer', $conditions['customer_scope'] === 'selected' ? ($conditions['customer_ids'] ?? []) : [], false],
            ['audience', $conditions['customer_scope'] === 'audiences' ? ($conditions['audience_ids'] ?? []) : [], false],
            ['product', $conditions['excluded_product_ids'] ?? [], true],
            ['category', $conditions['excluded_category_ids'] ?? [], true],
        ];

        $now = now();
        $rows = collect($groups)->flatMap(fn (array $group) => collect($group[1])->map(fn ($id): array => [
            'coupon_id' => $coupon->id,
            'target_type' => $group[0],
            'target_id' => (int) $id,
            'is_exclusion' => $group[2],
            'created_at' => $now,
            'updated_at' => $now,
        ]))->values()->all();

        $coupon->targets()->delete();
        foreach (array_chunk($rows, 1000) as $chunk) {
            DB::table('ecommerce_coupon_targets')->insert($chunk);
        }
    }

    private function checkoutConditions(
        EcommerceCoupon $coupon,
        array $productIds,
        array $categoryIds,
        ?int $customerId,
    ): array {
        $targets = $coupon->targets()
            ->select(['target_type', 'target_id', 'is_exclusion'])
            ->where(function ($query) use ($coupon, $productIds, $categoryIds, $customerId): void {
                $query->whereRaw('1 = 0');
                if ($coupon->applies_to === 'products' && $productIds) {
                    $query->orWhere(fn ($query) => $query
                        ->where('target_type', 'product')
                        ->where('is_exclusion', false)
                        ->whereIn('target_id', $productIds));
                }
                if ($coupon->applies_to === 'categories' && $categoryIds) {
                    $query->orWhere(fn ($query) => $query
                        ->where('target_type', 'category')
                        ->where('is_exclusion', false)
                        ->whereIn('target_id', $categoryIds));
                }
                if ($coupon->applies_to === 'collections') {
                    $query->orWhere(fn ($query) => $query
                        ->where('target_type', 'collection')
                        ->where('is_exclusion', false));
                }
                if ($coupon->customer_scope === 'selected' && $customerId) {
                    $query->orWhere(fn ($query) => $query
                        ->where('target_type', 'customer')
                        ->where('target_id', $customerId)
                        ->where('is_exclusion', false));
                }
                if ($coupon->customer_scope === 'audiences') {
                    $query->orWhere(fn ($query) => $query
                        ->where('target_type', 'audience')
                        ->where('is_exclusion', false));
                }
                if ($productIds) {
                    $query->orWhere(fn ($query) => $query
                        ->where('target_type', 'product')
                        ->where('is_exclusion', true)
                        ->whereIn('target_id', $productIds));
                }
                if ($categoryIds) {
                    $query->orWhere(fn ($query) => $query
                        ->where('target_type', 'category')
                        ->where('is_exclusion', true)
                        ->whereIn('target_id', $categoryIds));
                }
            })
            ->get()
            ->groupBy(fn ($target): string => ($target->is_exclusion ? 'exclude:' : 'include:').$target->target_type);
        $targetIds = fn (string $type, bool $excluded = false): array => $targets
            ->get(($excluded ? 'exclude:' : 'include:').$type, collect())
            ->pluck('target_id')
            ->map(fn ($id): int => (int) $id)
            ->values()
            ->all();

        return [
            ...($coupon->conditions ?? []),
            'applies_to' => $coupon->applies_to,
            'customer_scope' => $coupon->customer_scope,
            'product_ids' => $targetIds('product'),
            'category_ids' => $targetIds('category'),
            'collection_ids' => $targetIds('collection'),
            'customer_ids' => $targetIds('customer'),
            'audience_ids' => $targetIds('audience'),
            'excluded_product_ids' => $targetIds('product', true),
            'excluded_category_ids' => $targetIds('category', true),
        ];
    }

    private function isDuplicateCouponCode(QueryException $exception): bool
    {
        $message = strtolower($exception->getMessage());

        return in_array((string) ($exception->errorInfo[0] ?? $exception->getCode()), [
            '23000',
            '23505',
        ], true) && (str_contains($message, 'ecommerce_coupons_code_unique')
            || str_contains($message, 'ecommerce_coupons.code'));
    }
}
