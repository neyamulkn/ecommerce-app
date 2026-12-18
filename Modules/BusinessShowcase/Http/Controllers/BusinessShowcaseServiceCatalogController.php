<?php

namespace Modules\BusinessShowcase\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Modules\BusinessShowcase\Http\Requests\BusinessShowcaseServiceCatalogRequest;
use Modules\BusinessShowcase\Http\Resources\BusinessShowcaseServiceResource;
use Modules\BusinessShowcase\Services\BusinessShowcaseServiceCatalogService;

class BusinessShowcaseServiceCatalogController extends Controller
{
    public function __construct(private readonly BusinessShowcaseServiceCatalogService $serviceCatalog) {}

    public function index(BusinessShowcaseServiceCatalogRequest $request): JsonResponse
    {
        $services = $this->serviceCatalog->paginate($request->validated());

        return ApiResponse::success([
            'items' => BusinessShowcaseServiceResource::collection($services->getCollection()),
            'meta' => ApiResponse::paginationMeta($services),
        ], 'Services loaded successfully.');
    }

    public function show(string $slug): JsonResponse
    {
        $service = $this->serviceCatalog->details($slug);

        return ApiResponse::success([
            'service' => new BusinessShowcaseServiceResource($service),
            'related_services' => BusinessShowcaseServiceResource::collection(
                $this->serviceCatalog->related($service)
            ),
        ], 'Service details loaded successfully.');
    }
}
