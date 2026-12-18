<?php

namespace Modules\OffersPromotions\Services;

use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Validation\ValidationException;
use Modules\Ecommerce\Models\EcommerceOrder;
use Modules\OffersPromotions\Models\Offer;
use Modules\OffersPromotions\Models\OfferItem;

class OfferUsageService
{
    public function __construct(private readonly OfferEligibilityService $eligibility) {}

    public function consume(EcommerceOrder $order): void
    {
        if (! Schema::hasTable('offer_usages')) {
            return;
        }

        if (DB::connection()->transactionLevel() === 0) {
            DB::transaction(fn () => $this->consume($order));

            return;
        }

        $groups = $order->items()
            ->get(['id', 'product_id', 'variant_id', 'quantity', 'unit_price', 'pricing_snapshot'])
            ->filter(fn ($item): bool => filled(data_get($item->pricing_snapshot, 'offer.id')))
            ->groupBy(fn ($item): int => (int) data_get($item->pricing_snapshot, 'offer.id'))
            ->sortKeys();

        if ($groups->isEmpty()) {
            return;
        }

        $offerIds = $groups->keys()->map(fn ($id): int => (int) $id)->all();
        $offers = Offer::query()->whereKey($offerIds)->orderBy('id')->lockForUpdate()->get()->keyBy('id');
        $requiresCustomer = $offers->contains(fn (Offer $offer): bool => $offer->customer_scope !== 'everyone');
        $customer = $requiresCustomer && $order->customer_id ? $order->customer()->first() : null;
        $targetedOfferIds = $offers->filter(fn (Offer $offer): bool => in_array(
            $offer->customer_scope,
            ['customers', 'audiences'],
            true,
        ))->modelKeys();
        $customerTargets = $targetedOfferIds
            ? DB::table('offer_targets')
                ->whereIn('offer_id', $targetedOfferIds)
                ->where('scope', 'customer')
                ->where('is_exclusion', false)
                ->get(['offer_id', 'target_type', 'target_id'])
                ->groupBy('offer_id')
            : collect();

        foreach ($groups as $offerId => $items) {
            if (DB::table('offer_usages')->where('offer_id', $offerId)
                ->where('source_type', 'ecommerce_order')->where('source_id', $order->id)->exists()) {
                continue;
            }
            $offer = $offers->get($offerId);
            if (! $offer) {
                throw ValidationException::withMessages(['items' => 'An offer is no longer available.']);
            }
            if (! $this->eligibility->isActive($offer)) {
                throw ValidationException::withMessages([
                    'items' => "{$offer->name} is no longer available.",
                ]);
            }
            $targets = $customerTargets->get($offerId, collect());
            if (! $this->eligibility->customerEligible($offer, $customer, [
                'customer_ids' => $targets->where('target_type', 'customer')->pluck('target_id')
                    ->map(fn ($id): int => (int) $id)->all(),
                'audience_ids' => $targets->where('target_type', 'audience')->pluck('target_id')
                    ->map(fn ($id): int => (int) $id)->all(),
            ])) {
                throw ValidationException::withMessages([
                    'items' => "You are no longer eligible for {$offer->name}. Refresh checkout to see the current price.",
                ]);
            }
            $quantity = (int) $items->sum('quantity');
            $totalUsed = (int) DB::table('offer_usages')
                ->where('offer_id', $offer->id)
                ->whereNull('released_at')
                ->sum('quantity');
            $customerUsed = $order->customer_id
                ? (int) DB::table('offer_usages')
                    ->where('offer_id', $offer->id)
                    ->where('customer_id', $order->customer_id)
                    ->whereNull('released_at')
                    ->sum('quantity')
                : 0;
            $totalLimit = data_get($offer->settings, 'offer_quantity');
            $customerLimit = data_get($offer->settings, 'per_customer_limit');
            $orderLimit = data_get($offer->settings, 'per_order_limit');

            if ($orderLimit && $quantity > (int) $orderLimit) {
                throw ValidationException::withMessages([
                    'items' => "You can use {$offer->name} for up to {$orderLimit} units per order.",
                ]);
            }
            if ($totalLimit && $totalUsed + $quantity > (int) $totalLimit) {
                $remaining = max(0, (int) $totalLimit - $totalUsed);
                throw ValidationException::withMessages([
                    'items' => $remaining > 0
                        ? "Only {$remaining} units are left at the {$offer->name} offer price. Review your quantity and try again."
                        : "The promotional quantity for {$offer->name} has sold out. Your checkout prices have been refreshed.",
                ]);
            }
            if ($customerLimit && ! $order->customer_id) {
                throw ValidationException::withMessages([
                    'items' => "Sign in to use {$offer->name}; this offer has a per-customer limit.",
                ]);
            }
            if ($customerLimit && $customerUsed + $quantity > (int) $customerLimit) {
                $remaining = max(0, (int) $customerLimit - $customerUsed);
                throw ValidationException::withMessages([
                    'items' => $remaining > 0
                        ? "You can add {$remaining} more units from {$offer->name}. Review your quantity and try again."
                        : "You have reached the customer limit for {$offer->name}.",
                ]);
            }

            if ($offer->participation_required) {
                $itemIds = $items->map(fn ($item): int => (int) data_get($item->pricing_snapshot, 'offer.item_id'))
                    ->filter()->unique()->sort()->values()->all();
                $approved = OfferItem::query()
                    ->where('offer_id', $offer->id)
                    ->whereIn('id', $itemIds)
                    ->orderBy('id')
                    ->lockForUpdate()
                    ->get()
                    ->keyBy('id');
                $usedByItem = DB::table('offer_item_usages')
                    ->whereIn('offer_item_id', $itemIds)
                    ->whereNull('released_at')
                    ->selectRaw('offer_item_id, SUM(quantity) as used_quantity')
                    ->groupBy('offer_item_id')
                    ->pluck('used_quantity', 'offer_item_id')
                    ->map(fn ($used): int => (int) $used)
                    ->all();
                $customerLimitedItemIds = $approved
                    ->filter(fn (OfferItem $item): bool => $item->per_customer_limit !== null)
                    ->modelKeys();
                $usedByCustomerItem = $order->customer_id && $customerLimitedItemIds !== []
                    ? DB::table('offer_item_usages as usages')
                        ->join('ecommerce_order_items as order_items', 'order_items.id', '=', 'usages.order_item_id')
                        ->join('ecommerce_orders as orders', 'orders.id', '=', 'order_items.order_id')
                        ->whereIn('usages.offer_item_id', $customerLimitedItemIds)
                        ->where('orders.customer_id', $order->customer_id)
                        ->whereNull('usages.released_at')
                        ->selectRaw('usages.offer_item_id, SUM(usages.quantity) as used_quantity')
                        ->groupBy('usages.offer_item_id')
                        ->pluck('used_quantity', 'usages.offer_item_id')
                        ->map(fn ($used): int => (int) $used)
                        ->all()
                    : [];

                foreach ($items as $orderItem) {
                    $itemId = (int) data_get($orderItem->pricing_snapshot, 'offer.item_id');
                    $item = $approved->get($itemId);
                    if (! $item || $item->status !== 'approved'
                        || (int) $item->product_id !== (int) $orderItem->product_id
                        || (int) ($item->variant_id ?? 0) !== (int) ($orderItem->variant_id ?? 0)) {
                        throw ValidationException::withMessages(['items' => "An item in {$offer->name} is no longer available."]);
                    }

                    $expectedPrice = match ($offer->pricing_mode) {
                        'fixed_price' => (float) $offer->fixed_offer_price,
                        'price_range' => (float) $item->offer_price,
                        'discount_range' => (float) $item->offer_price,
                        default => null,
                    };
                    if ($expectedPrice !== null && abs((float) $orderItem->unit_price - $expectedPrice) > 0.001) {
                        throw ValidationException::withMessages(['items' => "The price for an item in {$offer->name} changed."]);
                    }

                    if ($item->offer_quantity !== null) {
                        $used = $usedByItem[$item->id] ?? 0;
                        if ($used + $orderItem->quantity > $item->offer_quantity) {
                            $remaining = max(0, $item->offer_quantity - $used);
                            throw ValidationException::withMessages([
                                'items' => $remaining > 0
                                    ? "Only {$remaining} units of {$orderItem->product_name} are left at the {$offer->name} offer price."
                                    : "The promotional quantity for {$orderItem->product_name} has sold out.",
                            ]);
                        }
                    }
                    if ($item->per_customer_limit !== null) {
                        $customerUsed = $usedByCustomerItem[$item->id] ?? 0;
                        if (! $order->customer_id) {
                            throw ValidationException::withMessages([
                                'items' => "Sign in to use {$offer->name}; {$orderItem->product_name} has a per-customer limit.",
                            ]);
                        }
                        if ($customerUsed + $orderItem->quantity > $item->per_customer_limit) {
                            $remaining = max(0, $item->per_customer_limit - $customerUsed);
                            throw ValidationException::withMessages([
                                'items' => $remaining > 0
                                    ? "You can add {$remaining} more units of {$orderItem->product_name} from {$offer->name}."
                                    : "You have reached the {$offer->name} limit for {$orderItem->product_name}.",
                            ]);
                        }
                    }
                    $usedByItem[$item->id] = ($usedByItem[$item->id] ?? 0) + $orderItem->quantity;
                    $usedByCustomerItem[$item->id] = ($usedByCustomerItem[$item->id] ?? 0) + $orderItem->quantity;

                    DB::table('offer_item_usages')->insert([
                        'offer_item_id' => $item->id,
                        'order_item_id' => $orderItem->id,
                        'quantity' => $orderItem->quantity,
                        'created_at' => now(),
                        'updated_at' => now(),
                    ]);
                }
            }

            DB::table('offer_usages')->insert([
                'offer_id' => $offer->id,
                'customer_id' => $order->customer_id,
                'source_type' => 'ecommerce_order',
                'source_id' => $order->id,
                'quantity' => $quantity,
                'discount_amount' => $items->sum(fn ($item): float => (float) data_get($item->pricing_snapshot, 'offer_discount', 0)),
                'metadata' => json_encode(['order_number' => $order->order_number], JSON_THROW_ON_ERROR),
                'created_at' => now(),
                'updated_at' => now(),
            ]);
        }
    }

    public function release(EcommerceOrder $order): void
    {
        if (! Schema::hasTable('offer_usages')) {
            return;
        }

        if (DB::connection()->transactionLevel() === 0) {
            DB::transaction(fn () => $this->release($order));

            return;
        }

        $query = DB::table('offer_usages')
            ->where('source_type', 'ecommerce_order')
            ->where('source_id', $order->id)
            ->whereIn('offer_id', $order->items()->get(['pricing_snapshot'])
                ->pluck('pricing_snapshot')->map(fn ($snapshot) => data_get($snapshot, 'offer.id'))
                ->filter()->unique()->all())
            ->whereNull('released_at');
        $offerIds = (clone $query)->pluck('offer_id')->unique()->sort()->values();
        if ($offerIds->isEmpty()) {
            return;
        }

        Offer::query()->whereKey($offerIds)->orderBy('id')->lockForUpdate()->get(['id']);
        $query->update(['released_at' => now(), 'updated_at' => now()]);
        DB::table('offer_item_usages')
            ->whereIn('order_item_id', $order->items()->pluck('id'))
            ->whereNull('released_at')
            ->update(['released_at' => now(), 'updated_at' => now()]);
    }

    public function releaseItems(EcommerceOrder $order, Collection $lines): void
    {
        if (! Schema::hasTable('offer_usages')) {
            return;
        }

        if (DB::connection()->transactionLevel() === 0) {
            DB::transaction(fn () => $this->releaseItems($order, $lines));

            return;
        }

        $groups = $lines
            ->filter(fn (array $line): bool => filled(data_get($line['item']->pricing_snapshot, 'offer.id')))
            ->groupBy(fn (array $line): int => (int) data_get($line['item']->pricing_snapshot, 'offer.id'))
            ->sortKeys();

        foreach ($groups as $offerId => $offerLines) {
            Offer::query()->whereKey($offerId)->lockForUpdate()->first();
            $usage = DB::table('offer_usages')
                ->where('offer_id', $offerId)
                ->where('source_type', 'ecommerce_order')
                ->where('source_id', $order->id)
                ->whereNull('released_at')
                ->lockForUpdate()
                ->first();
            if (! $usage) {
                continue;
            }

            $quantity = (int) $offerLines->sum('quantity');
            $discount = $offerLines->sum(function (array $line): float {
                $lineDiscount = (float) data_get($line['item']->pricing_snapshot, 'offer_discount', 0);

                return round($lineDiscount * $line['quantity'] / max(1, (int) $line['item']->quantity), 2);
            });
            $remainingQuantity = max(0, (int) $usage->quantity - $quantity);
            $remainingDiscount = max(0, round((float) $usage->discount_amount - $discount, 2));

            DB::table('offer_usages')->where('id', $usage->id)->update([
                'quantity' => $remainingQuantity,
                'discount_amount' => $remainingDiscount,
                'released_at' => $remainingQuantity === 0 ? now() : null,
                'updated_at' => now(),
            ]);

            foreach ($offerLines as $line) {
                $itemId = (int) data_get($line['item']->pricing_snapshot, 'offer.item_id');
                if (! $itemId) {
                    continue;
                }
                OfferItem::query()->whereKey($itemId)->lockForUpdate()->first();
                $itemUsage = DB::table('offer_item_usages')
                    ->where('offer_item_id', $itemId)
                    ->where('order_item_id', $line['item']->id)
                    ->whereNull('released_at')
                    ->lockForUpdate()
                    ->first();
                if ($itemUsage) {
                    $remaining = max(0, (int) $itemUsage->quantity - (int) $line['quantity']);
                    DB::table('offer_item_usages')->where('id', $itemUsage->id)->update([
                        'quantity' => $remaining,
                        'released_at' => $remaining === 0 ? now() : null,
                        'updated_at' => now(),
                    ]);
                }
            }
        }
    }
}
