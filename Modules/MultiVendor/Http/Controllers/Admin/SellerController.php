<?php

namespace Modules\MultiVendor\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Modules\MultiVendor\Http\Requests\SaveSellerRequest;
use Modules\MultiVendor\Http\Resources\SellerResource;
use Modules\MultiVendor\Models\Seller;
use Modules\MultiVendor\Services\SellerService;

class SellerController extends Controller
{
    public function __construct(private readonly SellerService $sellers) {}

    public function index(Request $request): JsonResponse
    {
        $filters = $request->validate([
            'search' => ['nullable', 'string', 'max:100'],
            'status' => ['nullable', 'in:active,inactive,pending'],
            'per_page' => ['nullable', 'integer', 'min:1', 'max:100'],
            'cursor' => ['nullable', 'string'],
        ]);
        $items = $this->sellers->paginate($filters);

        return ApiResponse::paginated($items, SellerResource::collection($items));
    }

    public function options(Request $request): JsonResponse
    {
        $filters = $request->validate([
            'search' => ['nullable', 'string', 'max:100'],
            'selected_id' => ['nullable', 'integer', 'min:1'],
            'limit' => ['nullable', 'integer', 'min:1', 'max:50'],
        ]);

        return ApiResponse::success($this->sellers->options($filters));
    }

    public function userOptions(Request $request): JsonResponse
    {
        $filters = $request->validate([
            'search' => ['nullable', 'string', 'max:100'],
            'selected_id' => ['nullable', 'integer', 'min:1'],
            'limit' => ['nullable', 'integer', 'min:1', 'max:50'],
        ]);

        return ApiResponse::success($this->sellers->userOptions($filters));
    }

    public function store(SaveSellerRequest $request): JsonResponse
    {
        return ApiResponse::success(
            new SellerResource($this->sellers->save(null, $request->validated())),
            'Seller created.',
            201,
        );
    }

    public function show(Seller $seller): JsonResponse
    {
        return ApiResponse::success(new SellerResource(
            $seller->load('user:id,name,email,status')->loadCount(['products', 'orders'])
        ));
    }

    public function update(SaveSellerRequest $request, Seller $seller): JsonResponse
    {
        return ApiResponse::success(new SellerResource($this->sellers->save($seller, $request->validated())));
    }

    public function destroy(Seller $seller): JsonResponse
    {
        $this->sellers->delete($seller);

        return ApiResponse::success(null);
    }

    public function approve(Seller $seller): JsonResponse
    {
        return ApiResponse::success(new SellerResource($this->sellers->approve($seller)), 'Seller approved.');
    }
}
