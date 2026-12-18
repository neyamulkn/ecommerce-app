<?php

namespace Modules\MultiVendor\Services;

use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;
use Modules\Ecommerce\Models\EcommerceOrderItem;
use Modules\Ecommerce\Models\EcommerceShipment;
use Modules\Ecommerce\Models\EcommerceShipmentItem;
use Modules\Ecommerce\Services\EcommerceShipmentService;
use Modules\MultiVendor\Models\Seller;
use Modules\MultiVendor\Models\SellerOrder;

class SellerOrderFulfillmentService
{
    public function __construct(
        private readonly SellerPortalSettings $settings,
        private readonly SellerOrderService $orders,
        private readonly EcommerceShipmentService $shipments,
    ) {}

    public function createShipment(
        Seller $seller,
        SellerOrder $sellerOrder,
        array $data,
        ?User $user,
    ): SellerOrder {
        $this->ensureSellerFulfillmentEnabled();
        $this->orders->owned($seller, $sellerOrder);

        $activeShipmentExists = EcommerceShipment::query()
            ->where('seller_order_id', $sellerOrder->id)
            ->where('status', '!=', 'cancelled')
            ->exists();
        if ($activeShipmentExists) {
            throw ValidationException::withMessages([
                'shipment' => 'This seller order already has an active shipment.',
            ]);
        }

        $items = EcommerceOrderItem::query()
            ->where('seller_order_id', $sellerOrder->id)
            ->whereColumn('quantity', '>', 'cancelled_quantity')
            ->get(['id', 'quantity', 'cancelled_quantity'])
            ->map(fn (EcommerceOrderItem $item): array => [
                'order_item_id' => $item->id,
                'quantity' => (int) $item->quantity - (int) $item->cancelled_quantity,
            ])
            ->values()
            ->all();

        if ($items === []) {
            throw ValidationException::withMessages(['shipment' => 'No fulfillable items remain in this order.']);
        }

        $this->shipments->create(
            $sellerOrder->order,
            [...$data, 'items' => $items],
            $user?->id,
        );

        return $this->orders->details($seller, $sellerOrder->refresh());
    }

    public function updateShipment(
        Seller $seller,
        SellerOrder $sellerOrder,
        EcommerceShipment $shipment,
        string $status,
        ?User $user,
    ): SellerOrder {
        $this->ensureSellerFulfillmentEnabled();
        $this->orders->owned($seller, $sellerOrder);
        abort_unless((int) $shipment->seller_order_id === (int) $sellerOrder->id, 404);

        $this->shipments->updateStatus($sellerOrder->order, $shipment, $status, $user?->id);

        return $this->orders->details($seller, $sellerOrder->refresh());
    }

    public function syncForShipment(EcommerceShipment $shipment): void
    {
        $sellerOrderIds = EcommerceShipmentItem::query()
            ->join('ecommerce_order_items', 'ecommerce_order_items.id', '=', 'ecommerce_shipment_items.order_item_id')
            ->where('ecommerce_shipment_items.shipment_id', $shipment->id)
            ->whereNotNull('ecommerce_order_items.seller_order_id')
            ->distinct()
            ->pluck('ecommerce_order_items.seller_order_id');

        if ($sellerOrderIds->count() === 1 && ! $shipment->seller_order_id) {
            $shipment->update(['seller_order_id' => (int) $sellerOrderIds->first()]);
        }

        SellerOrder::query()
            ->whereKey($sellerOrderIds)
            ->with('order:id,order_status')
            ->get(['id', 'order_id', 'status'])
            ->each(fn (SellerOrder $sellerOrder) => $this->syncStatus($sellerOrder));
    }

    private function syncStatus(SellerOrder $sellerOrder): void
    {
        $totalQuantity = (int) EcommerceOrderItem::query()
            ->where('seller_order_id', $sellerOrder->id)
            ->selectRaw('COALESCE(SUM(quantity - cancelled_quantity), 0) as quantity')
            ->value('quantity');

        $quantities = DB::table('ecommerce_shipment_items')
            ->join('ecommerce_shipments', 'ecommerce_shipments.id', '=', 'ecommerce_shipment_items.shipment_id')
            ->join('ecommerce_order_items', 'ecommerce_order_items.id', '=', 'ecommerce_shipment_items.order_item_id')
            ->where('ecommerce_order_items.seller_order_id', $sellerOrder->id)
            ->where('ecommerce_shipments.status', '!=', 'cancelled')
            ->selectRaw("SUM(CASE WHEN ecommerce_shipments.status = 'processing' THEN ecommerce_shipment_items.quantity ELSE 0 END) as processing_quantity")
            ->selectRaw("SUM(CASE WHEN ecommerce_shipments.status = 'ready_to_ship' THEN ecommerce_shipment_items.quantity ELSE 0 END) as ready_quantity")
            ->selectRaw("SUM(CASE WHEN ecommerce_shipments.status = 'shipped' THEN ecommerce_shipment_items.quantity ELSE 0 END) as shipped_quantity")
            ->selectRaw("SUM(CASE WHEN ecommerce_shipments.status = 'delivered' THEN ecommerce_shipment_items.quantity ELSE 0 END) as delivered_quantity")
            ->first();

        $processing = (int) ($quantities?->processing_quantity ?? 0);
        $ready = (int) ($quantities?->ready_quantity ?? 0);
        $shipped = (int) ($quantities?->shipped_quantity ?? 0);
        $delivered = (int) ($quantities?->delivered_quantity ?? 0);
        $inTransit = $shipped + $delivered;
        $allocated = $processing + $ready + $inTransit;

        $status = match (true) {
            $totalQuantity > 0 && $delivered >= $totalQuantity => 'completed',
            $totalQuantity > 0 && $inTransit >= $totalQuantity => 'shipped',
            $inTransit > 0 => 'partially_shipped',
            $totalQuantity > 0 && $ready >= $totalQuantity => 'ready_to_ship',
            $allocated > 0 => 'processing',
            default => $sellerOrder->order?->order_status ?? 'confirmed',
        };

        if ($sellerOrder->status !== $status) {
            $sellerOrder->update(['status' => $status]);
        }
    }

    private function ensureSellerFulfillmentEnabled(): void
    {
        if (! $this->settings->sellersManageFulfillment()) {
            throw ValidationException::withMessages([
                'fulfillment' => 'Order delivery is currently managed by the store admin.',
            ]);
        }
    }
}
