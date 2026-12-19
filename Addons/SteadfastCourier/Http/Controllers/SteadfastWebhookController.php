<?php

namespace Addons\SteadfastCourier\Http\Controllers;

use Addons\SteadfastCourier\Services\SteadfastCourier;
use Addons\SteadfastCourier\Services\SteadfastSettings;
use App\Http\Controllers\Controller;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Modules\Ecommerce\Data\CourierUpdate;
use Modules\Ecommerce\Models\EcommerceShipment;
use Modules\Ecommerce\Services\EcommerceCourierService;

class SteadfastWebhookController extends Controller
{
    public function __construct(
        private readonly SteadfastSettings $settings,
        private readonly SteadfastCourier $courier,
        private readonly EcommerceCourierService $couriers,
    ) {}

    public function __invoke(Request $request): JsonResponse
    {
        $token = $this->settings->webhookToken();
        $signature = hash_hmac('sha256', $request->getContent(), $token);
        if ($token === '' || ! hash_equals($signature, strtolower((string) $request->header('X-Signature')))) {
            return ApiResponse::error('Invalid signature.', 401);
        }

        $status = $request->input('status');
        $reference = (string) $request->input('consignment_id');
        $number = (string) $request->input('invoice');
        if ($request->input('notification_type') === 'delivery_status' && is_string($status) && $number !== '') {
            $shipment = EcommerceShipment::query()
                ->where('courier_provider', SteadfastCourier::KEY)
                ->where('shipment_number', $number)
                ->first();
            if ($shipment && in_array($shipment->courier_reference, [null, $reference], true)) {
                $update = $this->courier->update($status);
                $this->couriers->receive($shipment, new CourierUpdate($update->state, $update->label, $reference));
            }
        }

        // Other events, and parcels booked outside this shop, need no answer but must not be retried.
        return ApiResponse::success(null, 'Received.');
    }
}
