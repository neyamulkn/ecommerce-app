<?php

namespace Modules\Ecommerce\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\PaymentMethod;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Modules\Ecommerce\Http\Requests\ListCourierParcelsRequest;
use Modules\Ecommerce\Http\Requests\RecordCourierCashRequest;
use Modules\Ecommerce\Http\Requests\SendOrdersToCourierRequest;
use Modules\Ecommerce\Http\Requests\SendShipmentToCourierRequest;
use Modules\Ecommerce\Http\Resources\CourierParcelResource;
use Modules\Ecommerce\Models\EcommerceOrder;
use Modules\Ecommerce\Models\EcommerceShipment;
use Modules\Ecommerce\Services\EcommerceCourierCashService;
use Modules\Ecommerce\Services\EcommerceCourierService;

class EcommerceCourierController extends Controller
{
    public function __construct(
        private readonly EcommerceCourierService $couriers,
        private readonly EcommerceCourierCashService $cash,
    ) {}

    public function index(ListCourierParcelsRequest $request): JsonResponse
    {
        $search = trim((string) $request->validated('search'));
        $parcels = $this->cash->parcels($request->validated('tab', 'moving'))
            ->when($search !== '', fn ($query) => $query->where(fn ($query) => $query
                ->where('tracking_number', $search)
                ->orWhere('shipment_number', $search)
                ->orWhereHas('order', fn ($query) => $query
                    ->where('order_number', 'like', "%{$search}%")
                    ->orWhere('customer_phone', 'like', "%{$search}%")
                    ->orWhere('customer_name', 'like', "%{$search}%"))))
            ->with('order:id,order_number,customer_name,customer_phone,currency')
            ->latest('courier_booked_at')->latest('id')
            ->paginate((int) $request->validated('per_page', 25));

        return response()->json([
            'success' => true,
            'data' => CourierParcelResource::collection($parcels->items()),
            'meta' => [
                ...ApiResponse::paginationMeta($parcels),
                'summary' => $this->cash->summary(),
                'couriers' => $this->couriers->options(),
                'payment_methods' => PaymentMethod::query()->where('is_active', true)->availableFor('receive')
                    ->where('key', '!=', EcommerceOrder::CASH_ON_DELIVERY_METHOD)
                    ->orderBy('sort_order')->get(['key', 'name']),
            ],
        ]);
    }

    public function options(Request $request): JsonResponse
    {
        $this->authorizePermission($request, 'ecommerce-orders-edit');

        return ApiResponse::success($this->couriers->options());
    }

    public function send(SendShipmentToCourierRequest $request, EcommerceOrder $order, EcommerceShipment $shipment): JsonResponse
    {
        $this->authorizeShipment($request, $order, $shipment);
        $cash = $request->validated('cod_amount');
        $shipment = $this->couriers->send(
            $order, $shipment, $request->validated('courier'), $cash === null ? null : (float) $cash, $request->user()?->id,
        );

        return ApiResponse::success(new CourierParcelResource($shipment), "Sent to {$shipment->courier_name}.");
    }

    public function refresh(Request $request, EcommerceOrder $order, EcommerceShipment $shipment): JsonResponse
    {
        $this->authorizeShipment($request, $order, $shipment);
        $shipment = $this->couriers->refresh($shipment, $request->user()?->id);

        return ApiResponse::success(new CourierParcelResource($shipment), "{$shipment->courier_name}: {$shipment->courier_status}.");
    }

    public function sendOrders(SendOrdersToCourierRequest $request): JsonResponse
    {
        $this->authorizePermission($request, 'ecommerce-orders-edit');
        $ids = $request->validated('order_ids');
        $orders = EcommerceOrder::query()->whereKey($ids)
            ->when(! $this->canViewAll($request), fn ($query) => $query->where('assigned_to', $request->user()?->id))
            ->orderBy('id')->get();
        abort_unless($orders->count() === count($ids), 403);

        $result = $this->couriers->sendOrders($orders, $request->validated('courier'), $request->user()?->id);

        return ApiResponse::success($result, $result['sent'].' parcels sent'.($result['failed'] ? '; '.count($result['failed']).' orders need attention.' : '.'));
    }

    public function cashReceived(RecordCourierCashRequest $request): JsonResponse
    {
        $count = $this->cash->received($request->validated(), $request->user()?->id);

        return ApiResponse::success(null, "Payment recorded for {$count} parcels.");
    }

    private function authorizeShipment(Request $request, EcommerceOrder $order, EcommerceShipment $shipment): void
    {
        $this->authorizePermission($request, 'ecommerce-orders-edit');
        abort_unless($this->canViewAll($request) || (int) $order->assigned_to === (int) $request->user()?->id, 403);
        abort_unless((int) $shipment->order_id === (int) $order->id, 404);
    }

    private function canViewAll(Request $request): bool
    {
        return (bool) ($request->user()?->isSuperAdmin() || $request->user()?->hasPermission('ecommerce-orders'));
    }

    private function authorizePermission(Request $request, string $permission): void
    {
        abort_unless($request->user()?->isSuperAdmin() || $request->user()?->hasPermission($permission), 403);
    }
}
