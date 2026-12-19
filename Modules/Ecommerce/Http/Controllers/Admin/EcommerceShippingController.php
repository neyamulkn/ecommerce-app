<?php

namespace Modules\Ecommerce\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Modules\Ecommerce\Http\Requests\SaveEcommerceShippingZoneRequest;
use Modules\Ecommerce\Http\Requests\UpdateEcommerceShippingOptionsRequest;
use Modules\Ecommerce\Http\Resources\EcommerceShippingZoneResource;
use Modules\Ecommerce\Models\EcommerceShippingZone;
use Modules\Ecommerce\Services\EcommerceShippingAdminService;
use Modules\Ecommerce\Services\EcommerceShippingZoneService;

class EcommerceShippingController extends Controller
{
    public function __construct(
        private readonly EcommerceShippingZoneService $zones,
        private readonly EcommerceShippingAdminService $admin,
    ) {}

    public function index(): JsonResponse
    {
        return ApiResponse::success($this->admin->overview());
    }

    public function store(SaveEcommerceShippingZoneRequest $request): JsonResponse
    {
        $zone = $this->zones->save(new EcommerceShippingZone, $request->validated());

        return ApiResponse::success(new EcommerceShippingZoneResource($zone), 'Shipping zone added.', 201);
    }

    public function update(SaveEcommerceShippingZoneRequest $request, EcommerceShippingZone $zone): JsonResponse
    {
        $zone = $this->zones->save($zone, $request->validated());

        return ApiResponse::success(new EcommerceShippingZoneResource($zone), 'Shipping zone saved.');
    }

    public function destroy(EcommerceShippingZone $zone): JsonResponse
    {
        $this->zones->delete($zone);

        return ApiResponse::success(null, 'Shipping zone deleted.');
    }

    public function updateOptions(UpdateEcommerceShippingOptionsRequest $request): JsonResponse
    {
        $this->admin->updateOptions($request->validated());

        return ApiResponse::success($this->admin->overview(), 'Shipping options saved.');
    }

    public function useZonesForProducts(): JsonResponse
    {
        $count = $this->admin->useZonesForFixedProducts();

        return ApiResponse::success($this->admin->overview(), "{$count} products now use zone rates.");
    }
}
