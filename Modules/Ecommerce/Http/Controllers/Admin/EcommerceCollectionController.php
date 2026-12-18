<?php

namespace Modules\Ecommerce\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Modules\Ecommerce\Http\Requests\SaveEcommerceCollectionRequest;
use Modules\Ecommerce\Http\Resources\EcommerceCollectionResource;
use Modules\Ecommerce\Models\EcommerceCollection;
use Modules\Ecommerce\Services\EcommerceCollectionService;

class EcommerceCollectionController extends Controller
{
    public function __construct(private readonly EcommerceCollectionService $collections) {}

    public function index(Request $request): JsonResponse
    {
        $filters = $request->validate([
            'search' => ['nullable', 'string', 'max:100'],
            'mode' => ['nullable', 'in:manual,dynamic'],
            'status' => ['nullable', 'in:active,inactive'],
            'visibility' => ['nullable', 'in:public,internal'],
            'per_page' => ['nullable', 'integer', 'min:1', 'max:100'],
        ]);
        $items = $this->collections->paginate($filters);

        return ApiResponse::paginated($items, EcommerceCollectionResource::collection($items));
    }

    public function store(SaveEcommerceCollectionRequest $request): JsonResponse
    {
        $collection = $this->collections->save(new EcommerceCollection, $request->validated());

        return ApiResponse::success(new EcommerceCollectionResource($collection), 'Collection created.', 201);
    }

    public function show(EcommerceCollection $collection): JsonResponse
    {
        return ApiResponse::success(new EcommerceCollectionResource($collection->load('products:id')));
    }

    public function update(SaveEcommerceCollectionRequest $request, EcommerceCollection $collection): JsonResponse
    {
        return ApiResponse::success(
            new EcommerceCollectionResource($this->collections->save($collection, $request->validated())),
            'Collection updated.',
        );
    }

    public function destroy(EcommerceCollection $collection): JsonResponse
    {
        $this->collections->delete($collection);

        return ApiResponse::success(null, 'Collection removed. Existing orders are unchanged.');
    }

    public function products(Request $request, EcommerceCollection $collection): JsonResponse
    {
        $filters = $request->validate([
            'search' => ['nullable', 'string', 'max:100'],
            'per_page' => ['nullable', 'integer', 'min:1', 'max:100'],
        ]);
        $items = $this->collections->products($collection, $filters);

        return ApiResponse::paginated($items, $items->items());
    }

    public function productCandidates(Request $request): JsonResponse
    {
        $filters = $request->validate([
            'search' => ['nullable', 'string', 'max:100'],
            'status' => ['nullable', 'in:published,draft,scheduled,archived'],
            'category_id' => ['nullable', 'integer', 'exists:categories,id'],
            'minimum_price' => ['nullable', 'numeric', 'min:0'],
            'maximum_price' => ['nullable', 'numeric', 'gte:minimum_price'],
            'selected_only' => ['nullable', 'boolean'],
            'selected_ids' => ['nullable', 'array', 'max:500'],
            'selected_ids.*' => ['integer', 'min:1'],
            'cursor' => ['nullable', 'string', 'max:2048'],
        ]);
        $items = $this->collections->productCandidates($filters);

        return ApiResponse::paginated($items, $items->items());
    }

    public function metadata(): JsonResponse
    {
        return ApiResponse::success($this->collections->metadata());
    }

    public function options(Request $request): JsonResponse
    {
        $filters = $request->validate([
            'search' => ['nullable', 'string', 'max:100'],
            'selected_ids' => ['nullable', 'array', 'max:100'],
            'selected_ids.*' => ['integer', 'min:1'],
        ]);

        return ApiResponse::success($this->collections->options($filters));
    }
}
