<?php

namespace Modules\BusinessShowcase\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Modules\BusinessShowcase\Http\Requests\BusinessShowcaseProjectCatalogRequest;
use Modules\BusinessShowcase\Http\Resources\BusinessShowcaseProjectResource;
use Modules\BusinessShowcase\Services\BusinessShowcaseProjectCatalogService;

class BusinessShowcaseProjectCatalogController extends Controller
{
    public function __construct(private readonly BusinessShowcaseProjectCatalogService $projectCatalog) {}

    public function index(BusinessShowcaseProjectCatalogRequest $request): JsonResponse
    {
        $projects = $this->projectCatalog->paginate($request->validated());

        return ApiResponse::success([
            'items' => BusinessShowcaseProjectResource::collection($projects->getCollection()),
            'meta' => ApiResponse::paginationMeta($projects),
        ], 'Projects loaded successfully.');
    }

    public function show(string $slug): JsonResponse
    {
        $project = $this->projectCatalog->details($slug);

        return ApiResponse::success([
            'project' => new BusinessShowcaseProjectResource($project),
            'related_projects' => BusinessShowcaseProjectResource::collection(
                $this->projectCatalog->related($project)
            ),
        ], 'Project details loaded successfully.');
    }
}
