<?php

namespace Modules\Ecommerce\Services;

use Illuminate\Support\Collection;
use Modules\Ecommerce\Models\EcommerceOrder;
use Modules\Ecommerce\Models\EcommerceOrderItem;
use Modules\Ecommerce\Models\EcommerceProduct;
use Modules\Ecommerce\Models\EcommerceProductVariant;
use Modules\Ecommerce\Models\EcommerceStockMovement;

class EcommerceInventoryService
{
    public function reserve(
        EcommerceOrder $order,
        EcommerceProduct $product,
        ?EcommerceProductVariant $variant,
        int $quantity,
        string $source,
        ?int $createdBy = null,
        ?int $orderItemId = null,
    ): void {
        if ($product->product_structure === 'bundle') {
            $components = $product->getAttribute('bundle_quote')['components'] ?? [];
            $products = EcommerceProduct::query()->whereKey(array_column($components, 'product_id'))->get()->keyBy('id');
            $variants = EcommerceProductVariant::query()->whereKey(array_filter(array_column($components, 'variant_id')))->get()->keyBy('id');
            foreach ($components as $component) {
                $componentProduct = $products->get($component['product_id']);
                $componentVariant = $component['variant_id'] ? $variants->get($component['variant_id']) : null;
                if ($componentProduct->manage_stock) {
                    $this->reserve($order, $componentProduct, $componentVariant, $quantity * $component['quantity'], $source, $createdBy, $orderItemId);
                }
            }

            return;
        }
        $stockModel = $variant ?: $product;
        $before = (int) $stockModel->stock;
        $reserved = min($before, max(0, $quantity));

        if ($reserved === 0) {
            return;
        }

        $stockModel->decrement('stock', $reserved);

        $this->record(
            order: $order,
            product: $product,
            variant: $variant,
            movementType: 'order_reserved',
            quantityChange: -$reserved,
            stockBefore: $before,
            stockAfter: $before - $reserved,
            source: $source,
            createdBy: $createdBy,
            orderItemId: $orderItemId,
            note: $reserved < $quantity
                ? "{$reserved} unit(s) reserved; ".($quantity - $reserved).' unit(s) backordered.'
                : "Stock reserved for order {$order->order_number}.",
        );
    }

    /**
     * @param  Collection<int, array{item: EcommerceOrderItem, quantity: int}>  $lines
     */
    public function restock(
        EcommerceOrder $order,
        Collection $lines,
        string $movementType,
        string $source,
        ?int $createdBy = null,
        ?int $returnId = null,
        ?string $note = null,
    ): void {
        if ($lines->isEmpty()) {
            return;
        }

        $bundleLines = $lines->filter(fn (array $line): bool => filled(data_get($line['item']->pricing_snapshot, 'bundle.components')));
        foreach ($bundleLines as $line) {
            foreach (data_get($line['item']->pricing_snapshot, 'bundle.components', []) as $component) {
                $product = EcommerceProduct::withTrashed()->whereKey($component['product_id'])->lockForUpdate()->first();
                $variant = $component['variant_id']
                    ? EcommerceProductVariant::query()->whereKey($component['variant_id'])->lockForUpdate()->first() : null;
                if (! $product || ($component['variant_id'] && ! $variant)) {
                    continue;
                }
                $outstanding = max(0, -(int) EcommerceStockMovement::query()
                    ->where('order_id', $order->id)->where('order_item_id', $line['item']->id)
                    ->where('product_id', $component['product_id'])->where('variant_id', $component['variant_id'])
                    ->sum('quantity_change'));
                $quantity = min($outstanding, max(0, (int) $line['quantity']) * (int) $component['quantity']);
                if (! $quantity) {
                    continue;
                }
                $stockModel = $variant ?: $product;
                $before = (int) $stockModel->stock;
                $stockModel->increment('stock', $quantity);
                $this->record($order, $product, $variant, $movementType, $quantity, $before, $before + $quantity, $source, $createdBy,
                    $line['item']->id, $returnId, $component['title'], $component['sku'], $note);
            }
        }
        $lines = $lines->reject(fn (array $line): bool => filled(data_get($line['item']->pricing_snapshot, 'bundle.components')));
        if ($lines->isEmpty()) {
            return;
        }

        $reservedByItem = collect();
        $hasReservationLedger = false;
        if (in_array($movementType, ['order_cancelled', 'order_item_cancelled'], true)) {
            $reservedByItem = EcommerceStockMovement::query()
                ->where('order_id', $order->id)
                ->whereNotNull('order_item_id')
                ->whereIn('movement_type', ['order_reserved', 'order_cancelled', 'order_item_cancelled'])
                ->selectRaw("order_item_id, SUM(CASE WHEN movement_type = 'order_reserved' THEN ABS(quantity_change) ELSE -quantity_change END) as reserved_quantity")
                ->groupBy('order_item_id')
                ->pluck('reserved_quantity', 'order_item_id');
            $hasReservationLedger = $reservedByItem->isNotEmpty();
        }

        $products = EcommerceProduct::withTrashed()
            ->select(['id', 'title', 'sku', 'stock', 'manage_stock'])
            ->whereIn('id', $lines->pluck('item.product_id')->filter()->unique())
            ->lockForUpdate()
            ->get()
            ->keyBy('id');
        $variants = EcommerceProductVariant::query()
            ->select(['id', 'product_id', 'sku', 'stock'])
            ->whereIn('id', $lines->pluck('item.variant_id')->filter()->unique())
            ->lockForUpdate()
            ->get()
            ->keyBy('id');

        foreach ($lines as $line) {
            $item = $line['item'];
            $quantity = max(0, (int) $line['quantity']);
            if ($hasReservationLedger || $movementType === 'order_item_cancelled') {
                $quantity = min($quantity, max(0, (int) $reservedByItem->get($item->id, 0)));
            }
            $product = $products->get($item->product_id);
            $variant = $item->variant_id ? $variants->get($item->variant_id) : null;

            if (! $quantity || ! $product?->manage_stock || ($item->variant_id && ! $variant)) {
                continue;
            }

            $stockModel = $variant ?: $product;
            $before = (int) $stockModel->stock;
            $stockModel->increment('stock', $quantity);

            $this->record(
                order: $order,
                product: $product,
                variant: $variant,
                movementType: $movementType,
                quantityChange: $quantity,
                stockBefore: $before,
                stockAfter: $before + $quantity,
                source: $source,
                createdBy: $createdBy,
                orderItemId: $item->id,
                returnId: $returnId,
                productName: $item->product_name,
                sku: $item->sku,
                note: $note,
            );
        }
    }

    private function record(
        EcommerceOrder $order,
        EcommerceProduct $product,
        ?EcommerceProductVariant $variant,
        string $movementType,
        int $quantityChange,
        int $stockBefore,
        int $stockAfter,
        string $source,
        ?int $createdBy,
        ?int $orderItemId = null,
        ?int $returnId = null,
        ?string $productName = null,
        ?string $sku = null,
        ?string $note = null,
    ): void {
        EcommerceStockMovement::query()->create([
            'order_id' => $order->id,
            'order_item_id' => $orderItemId,
            'return_id' => $returnId,
            'product_id' => $product->id,
            'variant_id' => $variant?->id,
            'product_name' => $productName ?: $product->title,
            'sku' => $sku ?: ($variant?->sku ?: $product->sku),
            'movement_type' => $movementType,
            'quantity_change' => $quantityChange,
            'stock_before' => $stockBefore,
            'stock_after' => $stockAfter,
            'source' => $source,
            'note' => $note,
            'created_by' => $createdBy,
        ]);
    }
}
