<?php

namespace Modules\BusinessShowcase\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Modules\BusinessShowcase\Http\Requests\BusinessShowcaseProductRequest;
use Modules\BusinessShowcase\Http\Resources\BusinessShowcaseProductResource;
use Modules\BusinessShowcase\Models\BusinessShowcaseProduct;
use Modules\BusinessShowcase\Services\BusinessShowcaseProductService;

class BusinessShowcaseProductController extends Controller
{
    public function __construct(private readonly BusinessShowcaseProductService $productService) {}

    public function index(Request $request): JsonResponse
    {
        $products = $this->productService->paginate($request->all());

        return response()->json([
            'success' => true,
            'message' => 'Products loaded successfully.',
            'data' => BusinessShowcaseProductResource::collection($products->items()),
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

    public function options(Request $request): JsonResponse
    {
        $validated = $request->validate(['exclude_product_id' => ['nullable', 'integer']]);

        return response()->json([
            'success' => true,
            'message' => 'Product form options loaded successfully.',
            'data' => $this->productService->formOptions($validated['exclude_product_id'] ?? null),
        ]);
    }

    public function store(BusinessShowcaseProductRequest $request): JsonResponse
    {
        return response()->json([
            'success' => true,
            'message' => 'Product created successfully.',
            'data' => new BusinessShowcaseProductResource($this->productService->create($request->validated())),
        ], 201);
    }

    public function show(BusinessShowcaseProduct $businessShowcaseProduct): JsonResponse
    {
        return response()->json([
            'success' => true,
            'message' => 'Product loaded successfully.',
            'data' => new BusinessShowcaseProductResource(
                $businessShowcaseProduct->load($this->productService->relations())
            ),
        ]);
    }

    public function update(
        BusinessShowcaseProductRequest $request,
        BusinessShowcaseProduct $businessShowcaseProduct
    ): JsonResponse {
        return response()->json([
            'success' => true,
            'message' => 'Product updated successfully.',
            'data' => new BusinessShowcaseProductResource(
                $this->productService->update($businessShowcaseProduct, $request->validated())
            ),
        ]);
    }

    public function destroy(BusinessShowcaseProduct $businessShowcaseProduct): JsonResponse
    {
        $this->productService->delete($businessShowcaseProduct);

        return response()->json([
            'success' => true,
            'message' => 'Product deleted successfully.',
            'data' => null,
        ]);
    }

    public function status(Request $request, BusinessShowcaseProduct $businessShowcaseProduct): JsonResponse
    {
        $validated = $request->validate([
            'status' => ['required', Rule::in(['draft', 'published', 'archived'])],
        ]);

        return response()->json([
            'success' => true,
            'message' => 'Product status updated successfully.',
            'data' => new BusinessShowcaseProductResource(
                $this->productService->updateStatus($businessShowcaseProduct, $validated['status'])
            ),
        ]);
    }
}
