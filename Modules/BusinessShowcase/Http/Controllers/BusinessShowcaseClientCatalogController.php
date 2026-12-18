<?php

namespace Modules\BusinessShowcase\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Modules\BusinessShowcase\Http\Requests\BusinessShowcaseClientCatalogRequest;
use Modules\BusinessShowcase\Http\Resources\BusinessShowcaseClientResource;
use Modules\BusinessShowcase\Services\BusinessShowcaseClientCatalogService;

class BusinessShowcaseClientCatalogController extends Controller
{
    public function __construct(private readonly BusinessShowcaseClientCatalogService $clients) {}

    public function index(BusinessShowcaseClientCatalogRequest $request): JsonResponse
    {
        $clients = $this->clients->paginate($request->validated());

        return ApiResponse::success([
            'items' => BusinessShowcaseClientResource::collection(
                $clients->getCollection()
            ),
            'meta' => ApiResponse::paginationMeta($clients),
            'relationship_counts' => $this->clients->relationshipCounts(),
        ], 'Clients and partners loaded successfully.');
    }
}
