<?php

namespace Modules\Ecommerce\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Support\ModuleStatus;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Modules\Ecommerce\Http\Requests\BulkEcommerceProductRequest;
use Modules\Ecommerce\Http\Requests\SaveEcommerceProductRequest;
use Modules\Ecommerce\Http\Resources\EcommerceProductListResource;
use Modules\Ecommerce\Http\Resources\EcommerceProductResource;
use Modules\Ecommerce\Models\EcommerceProduct;
use Modules\Ecommerce\Services\EcommerceProductService;

class EcommerceProductController extends Controller
{
    public function __construct(private readonly EcommerceProductService $products) {}

    public function index(Request $request): JsonResponse
    {
        $products = $this->products->paginate($request->all());

        return response()->json([
            'success' => true,
            'message' => 'Products loaded successfully.',
            'data' => EcommerceProductListResource::collection($products->items()),
            'meta' => [
                'current_page' => $products->currentPage(),
                'last_page' => $products->lastPage(),
                'per_page' => $products->perPage(),
                'total' => $products->total(),
                'from' => $products->firstItem(),
                'to' => $products->lastItem(),
            ],
        ]);
    }

    public function store(SaveEcommerceProductRequest $request): JsonResponse
    {
        $product = $this->products->create($request->validated());

        return response()->json([
            'success' => true,
            'message' => 'Product created successfully.',
            'data' => new EcommerceProductResource($product),
        ], 201);
    }

    public function summary(): JsonResponse
    {
        return response()->json([
            'success' => true,
            'message' => 'Product summary loaded successfully.',
            'data' => $this->products->summary(),
        ]);
    }

    public function formOptions(): JsonResponse
    {
        return response()->json([
            'success' => true,
            'data' => ['seller_enabled' => ModuleStatus::enabled('multi-vendor')],
        ]);
    }

    public function bulkStatus(BulkEcommerceProductRequest $request): JsonResponse
    {
        $data = $request->validated();
        $updated = $this->products->updateStatus($data['ids'], $data['status']);

        return response()->json([
            'success' => true,
            'message' => 'Selected product statuses updated successfully.',
            'data' => ['updated' => $updated],
        ]);
    }

    public function bulkDelete(BulkEcommerceProductRequest $request): JsonResponse
    {
        $deleted = $this->products->deleteMany($request->validated('ids'));

        return response()->json([
            'success' => true,
            'message' => 'Selected products deleted successfully.',
            'data' => ['deleted' => $deleted],
        ]);
    }

    public function show(EcommerceProduct $product): JsonResponse
    {
        return response()->json([
            'success' => true,
            'message' => 'Product loaded successfully.',
            'data' => new EcommerceProductResource($this->products->freshProduct($product)),
        ]);
    }

    public function update(SaveEcommerceProductRequest $request, EcommerceProduct $product): JsonResponse
    {
        $product = $this->products->update($product, $request->validated());

        return response()->json([
            'success' => true,
            'message' => 'Product updated successfully.',
            'data' => new EcommerceProductResource($product),
        ]);
    }

    public function destroy(EcommerceProduct $product): JsonResponse
    {
        $this->products->delete($product);

        return response()->json([
            'success' => true,
            'message' => 'Product deleted successfully.',
            'data' => null,
        ]);
    }
}
