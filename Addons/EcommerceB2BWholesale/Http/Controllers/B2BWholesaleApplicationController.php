<?php

namespace Addons\EcommerceB2BWholesale\Http\Controllers;

use Addons\EcommerceB2BWholesale\Http\Requests\B2BWholesaleApplicationIndexRequest;
use Addons\EcommerceB2BWholesale\Http\Requests\ReviewB2BWholesaleApplicationRequest;
use Addons\EcommerceB2BWholesale\Http\Resources\B2BWholesaleApplicationResource;
use Addons\EcommerceB2BWholesale\Models\B2BWholesaleApplication;
use Addons\EcommerceB2BWholesale\Models\B2BWholesaleApplicationDocument;
use Addons\EcommerceB2BWholesale\Services\B2BWholesaleApplicationDocumentService;
use Addons\EcommerceB2BWholesale\Services\B2BWholesaleApplicationService;
use App\Http\Controllers\Controller;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;

class B2BWholesaleApplicationController extends Controller
{
    public function __construct(
        private readonly B2BWholesaleApplicationService $applications,
        private readonly B2BWholesaleApplicationDocumentService $documents,
    ) {}

    public function index(B2BWholesaleApplicationIndexRequest $request): JsonResponse
    {
        $paginator = $this->applications->paginate($request->validated());

        return ApiResponse::paginated($paginator, B2BWholesaleApplicationResource::collection($paginator->getCollection()));
    }

    public function options(): JsonResponse
    {
        return ApiResponse::success($this->applications->options());
    }

    public function show(B2BWholesaleApplication $application): JsonResponse
    {
        return ApiResponse::success(new B2BWholesaleApplicationResource($this->applications->load($application)));
    }

    public function review(ReviewB2BWholesaleApplicationRequest $request, B2BWholesaleApplication $application): JsonResponse
    {
        $reviewed = $this->applications->review($application, $request->validated(), $request->user());

        return ApiResponse::success(new B2BWholesaleApplicationResource($reviewed), 'Wholesale application updated.');
    }

    public function document(B2BWholesaleApplication $application, B2BWholesaleApplicationDocument $document): mixed
    {
        abort_unless($document->application_id === $application->id, 404);

        return $this->documents->download($document);
    }
}
