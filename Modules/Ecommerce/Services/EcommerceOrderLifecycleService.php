<?php

namespace Modules\Ecommerce\Services;

use App\Services\Invoice\InvoiceManager;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Event;
use Illuminate\Validation\ValidationException;
use Modules\Ecommerce\Models\EcommerceOrder;

class EcommerceOrderLifecycleService
{
    private const PROGRESS = ['pending', 'confirmed', 'completed'];

    public function __construct(
        private readonly InvoiceManager $invoices,
        private readonly EcommerceOrderActivityService $activities,
        private readonly EcommerceOrderNotifier $notifier,
        private readonly EcommerceInventoryService $inventory,
    ) {}

    public function recordInitial(
        EcommerceOrder $order,
        string $source = 'storefront',
        ?int $createdBy = null,
    ): void {
        if ($order->activities()->where('event_key', 'ecommerce.order_status_changed')->exists()) {
            return;
        }

        $this->activities->statusChanged($order, null, $order->order_status, $createdBy, $source);
    }

    public function transition(
        EcommerceOrder $order,
        string $toStatus,
        ?int $changedBy = null,
        string $source = 'admin',
        ?string $note = null,
    ): EcommerceOrder {
        $changed = false;
        $order = DB::transaction(function () use ($order, $toStatus, $changedBy, $source, $note, &$changed): EcommerceOrder {
            $order = EcommerceOrder::query()->lockForUpdate()->findOrFail($order->id);
            $fromStatus = $order->order_status;

            if ($fromStatus === $toStatus) {
                return $order;
            }

            $this->validateTransition($order, $toStatus, $source);
            if ($toStatus === 'cancelled') {
                $this->cancelInvoice($order);
                $order->shipments()->whereIn('status', ['processing', 'ready_to_ship'])->update(['status' => 'cancelled']);
                $this->restoreStock($order, $changedBy, $source, $note);
                app(EcommerceCouponService::class)->release($order);
            }

            $order->update(['order_status' => $toStatus]);
            if ($toStatus === 'cancelled') {
                Event::dispatch('ecommerce.order.cancelled', [$order]);
            }
            $this->activities->statusChanged($order, $fromStatus, $toStatus, $changedBy, $source, $note);
            $changed = true;

            return $order;
        });

        if ($changed) {
            $this->notifier->statusChanged($order, $note);
            if ($toStatus === 'completed') {
                Event::dispatch('ecommerce.order.completed', [$order->refresh()]);
            }
        }

        return $order->refresh();
    }

    public function bulkTransition(
        Collection $orders,
        string $toStatus,
        ?int $changedBy = null,
        string $source = 'admin_bulk',
    ): array {
        $updated = 0;
        $skipped = [];
        $allowedFromStatuses = match ($toStatus) {
            'confirmed' => ['pending'],
            'completed' => ['confirmed'],
            default => null,
        };

        foreach ($orders as $order) {
            if ($order->order_status === $toStatus
                || ($allowedFromStatuses !== null && ! in_array($order->order_status, $allowedFromStatuses, true))) {
                $skipped[] = $order->order_number;

                continue;
            }

            try {
                $this->transition($order, $toStatus, $changedBy, $source);
                $updated++;
            } catch (ValidationException) {
                $skipped[] = $order->order_number;
            }
        }

        return ['updated' => $updated, 'skipped' => $skipped];
    }

    private function validateTransition(EcommerceOrder $order, string $toStatus, string $source): void
    {
        if (! in_array($toStatus, [...self::PROGRESS, 'cancelled'], true)) {
            throw ValidationException::withMessages(['order_status' => 'Select a valid order status.']);
        }
        if (in_array($order->order_status, ['completed', 'partially_returned', 'returned', 'cancelled'], true)) {
            throw ValidationException::withMessages(['order_status' => 'A completed or cancelled order cannot be changed.']);
        }
        if (! in_array($order->order_status, self::PROGRESS, true)
            && ! in_array($toStatus, ['completed', 'cancelled'], true)) {
            throw ValidationException::withMessages(['order_status' => 'Shipment progress must be managed from the fulfillment section.']);
        }
        if ($toStatus !== 'cancelled'
            && array_search($toStatus, self::PROGRESS, true) < array_search($order->order_status, self::PROGRESS, true)) {
            throw ValidationException::withMessages(['order_status' => 'An order cannot move back to an earlier stage.']);
        }
        if ($toStatus === 'cancelled' && in_array($order->payment_status, ['paid', 'partial'], true)) {
            throw ValidationException::withMessages(['order_status' => 'Refund received payments before cancelling this order.']);
        }
        if ($toStatus === 'cancelled'
            && $source === 'customer'
            && ! in_array($order->order_status, ['pending', 'confirmed'], true)) {
            throw ValidationException::withMessages(['order_status' => 'This order has already entered fulfillment.']);
        }
        if ($toStatus === 'cancelled' && in_array($order->order_status, ['partially_shipped', 'shipped', 'completed', 'partially_returned', 'returned'], true)) {
            throw ValidationException::withMessages(['order_status' => 'A shipped order cannot be cancelled. Use the return or refund process instead.']);
        }
        if ($toStatus === 'completed' && $this->requiresShipping($order)) {
            throw ValidationException::withMessages(['order_status' => 'Complete physical orders by delivering all shipments.']);
        }
    }

    private function cancelInvoice(EcommerceOrder $order): void
    {
        $invoice = $order->invoices()->whereNotIn('status', ['cancelled', 'void'])->first();
        if (! $invoice) {
            return;
        }

        $invoice->status === 'draft'
            ? $this->invoices->deleteDraft($invoice)
            : $this->invoices->cancel($invoice);
    }

    private function requiresShipping(EcommerceOrder $order): bool
    {
        return DB::table('ecommerce_order_items')
            ->leftJoin('ecommerce_products', 'ecommerce_products.id', '=', 'ecommerce_order_items.product_id')
            ->where('ecommerce_order_items.order_id', $order->id)
            ->where(fn ($query) => $query
                ->whereNull('ecommerce_order_items.product_id')
                ->orWhereNull('ecommerce_products.id')
                ->orWhere('ecommerce_products.product_type', '!=', 'digital'))
            ->exists();
    }

    private function restoreStock(
        EcommerceOrder $order,
        ?int $changedBy,
        string $source,
        ?string $reason,
    ): void {
        $order->loadMissing('items');
        $this->inventory->restock(
            $order,
            $order->items
                ->map(fn ($item): array => [
                    'item' => $item,
                    'quantity' => max(0, (int) $item->quantity - (int) $item->cancelled_quantity),
                ])
                ->filter(fn (array $line): bool => $line['quantity'] > 0),
            'order_cancelled',
            $source,
            $changedBy,
            note: filled($reason)
                ? "Order cancelled: {$reason}"
                : "Stock returned after order {$order->order_number} was cancelled.",
        );
    }
}
