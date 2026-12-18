<?php

namespace Modules\Marketing\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Modules\Marketing\Http\Requests\SaveAudienceRequest;
use Modules\Marketing\Models\MarketingAudience;
use Modules\Marketing\Services\MarketingAudienceService;

class MarketingAudienceController extends Controller
{
    public function __construct(private readonly MarketingAudienceService $audiences) {}

    public function index(Request $request): JsonResponse
    {
        $items = $this->audiences->paginate($request->query());

        return ApiResponse::paginated($items, $items->items());
    }

    public function meta(): JsonResponse
    {
        return ApiResponse::success(['sources' => $this->audiences->sources()]);
    }

    public function store(SaveAudienceRequest $request): JsonResponse
    {
        return ApiResponse::success($this->audiences->save($request->validated(), null, $request->user()->id), 'Audience created.', 201);
    }

    public function update(SaveAudienceRequest $request, MarketingAudience $audience): JsonResponse
    {
        return ApiResponse::success($this->audiences->save($request->validated(), $audience, $request->user()->id), 'Audience updated.');
    }

    public function destroy(MarketingAudience $audience): JsonResponse
    {
        abort_if($audience->campaigns()->exists(), 422, 'This audience is used by a campaign.');
        $audience->delete();

        return ApiResponse::success(message: 'Audience deleted.');
    }

    public function preview(Request $request): JsonResponse
    {
        return ApiResponse::success($this->audiences->preview(
            (array) $request->input('filters', []),
            (int) $request->input('page', 1),
            (int) $request->input('per_page', 15),
        ));
    }
}
