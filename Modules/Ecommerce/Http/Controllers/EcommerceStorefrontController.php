<?php

namespace Modules\Ecommerce\Http\Controllers;

use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Modules\Ecommerce\Http\Requests\StorefrontProductIndexRequest;
use Modules\Ecommerce\Http\Resources\StorefrontProductResource;
use Modules\Ecommerce\Services\EcommerceStorefrontService;

class EcommerceStorefrontController extends Controller
{
    public function __construct(private readonly EcommerceStorefrontService $storefront) {}

    public function index(StorefrontProductIndexRequest $request): JsonResponse
    {
        $products = $this->storefront->paginate($request->validated());
        $items = $this->storefront->attachPricingExtensions(
            collect($products->items()),
            $request,
        );

        return response()->json([
            'success' => true,
            'message' => 'Products loaded successfully.',
            'data' => StorefrontProductResource::collection($items),
            'meta' => [
                'current_page' => $products->currentPage(),
                'last_page' => $products->lastPage(),
                'per_page' => $products->perPage(),
                'total' => $products->total(),
                'from' => $products->firstItem(),
                'to' => $products->lastItem(),
            ],
            ...($request->boolean('include_filters')
                ? ['filters' => $this->storefront->filterOptions()]
                : []),
        ]);
    }

    /** Categories (with parent and icon) and brands for storefront navigation and search. */
    public function catalogOptions(): JsonResponse
    {
        return response()->json([
            'success' => true,
            'message' => 'Catalog options loaded successfully.',
            'data' => $this->storefront->filterOptions(),
        ]);
    }

    public function show(Request $request, string $slug): JsonResponse
    {
        $product = $this->storefront->findBySlug($slug);
        $this->storefront->attachPricingExtensions(collect([$product]), $request, true);

        return response()->json([
            'success' => true,
            'message' => 'Product loaded successfully.',
            'data' => new StorefrontProductResource($product),
        ]);
    }
}
