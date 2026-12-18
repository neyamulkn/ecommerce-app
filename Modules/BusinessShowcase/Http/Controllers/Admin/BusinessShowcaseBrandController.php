<?php

namespace Modules\BusinessShowcase\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Modules\BusinessShowcase\Http\Requests\BusinessShowcaseBrandRequest;
use Modules\BusinessShowcase\Http\Resources\BusinessShowcaseBrandResource;
use Modules\BusinessShowcase\Models\BusinessShowcaseBrand;
use Modules\BusinessShowcase\Services\BusinessShowcaseBrandService;

class BusinessShowcaseBrandController extends Controller
{
    public function __construct(private readonly BusinessShowcaseBrandService $brandService) {}

    public function index(Request $request): JsonResponse
    {
        $brands = $this->brandService->paginate($request->all());

        return response()->json([
            'success' => true,
            'message' => 'Brands loaded successfully.',
            'data' => BusinessShowcaseBrandResource::collection($brands->items()),
            'meta' => [
                'current_page' => $brands->currentPage(),
                'last_page' => $brands->lastPage(),
                'per_page' => $brands->perPage(),
                'total' => $brands->total(),
                'from' => $brands->firstItem(),
                'to' => $brands->lastItem(),
            ],
        ]);
    }

    public function store(BusinessShowcaseBrandRequest $request): JsonResponse
    {
        return response()->json([
            'success' => true,
            'message' => 'Brand created successfully.',
            'data' => new BusinessShowcaseBrandResource($this->brandService->create($request->validated())),
        ], 201);
    }

    public function update(
        BusinessShowcaseBrandRequest $request,
        BusinessShowcaseBrand $businessShowcaseBrand
    ): JsonResponse {
        return response()->json([
            'success' => true,
            'message' => 'Brand updated successfully.',
            'data' => new BusinessShowcaseBrandResource(
                $this->brandService->update($businessShowcaseBrand, $request->validated())
            ),
        ]);
    }

    public function destroy(BusinessShowcaseBrand $businessShowcaseBrand): JsonResponse
    {
        $this->brandService->delete($businessShowcaseBrand);

        return response()->json([
            'success' => true,
            'message' => 'Brand deleted successfully.',
            'data' => null,
        ]);
    }
}
