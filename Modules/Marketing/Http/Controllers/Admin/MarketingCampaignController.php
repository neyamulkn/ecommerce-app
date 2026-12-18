<?php

namespace Modules\Marketing\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\ShortLink;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Modules\Marketing\Http\Requests\SaveCampaignRequest;
use Modules\Marketing\Http\Resources\MarketingCampaignResource;
use Modules\Marketing\Models\MarketingCampaign;
use Modules\Marketing\Models\MarketingCampaignRecipient;
use Modules\Marketing\Services\MarketingCampaignService;

class MarketingCampaignController extends Controller
{
    public function __construct(private readonly MarketingCampaignService $campaigns) {}

    public function index(Request $request): JsonResponse
    {
        $items = $this->campaigns->paginate($request->query());

        return ApiResponse::paginated($items, MarketingCampaignResource::collection($items->items()));
    }

    public function summary(): JsonResponse
    {
        return ApiResponse::success($this->campaigns->summary());
    }

    public function meta(): JsonResponse
    {
        return ApiResponse::success($this->campaigns->meta());
    }

    public function store(SaveCampaignRequest $request): JsonResponse
    {
        return ApiResponse::success(new MarketingCampaignResource($this->campaigns->save($request->validated(), null, $request->user()->id)), 'Campaign draft created.', 201);
    }

    public function show(MarketingCampaign $campaign): JsonResponse
    {
        return ApiResponse::success(new MarketingCampaignResource($campaign->load(['audience', 'channels'])));
    }

    public function update(SaveCampaignRequest $request, MarketingCampaign $campaign): JsonResponse
    {
        return ApiResponse::success(new MarketingCampaignResource($this->campaigns->save($request->validated(), $campaign, $request->user()->id)), 'Campaign updated.');
    }

    public function destroy(MarketingCampaign $campaign): JsonResponse
    {
        abort_unless(in_array($campaign->status, ['draft', 'paused'], true), 422, 'Only draft or paused campaigns can be deleted.');
        $recipientIds = $campaign->recipients()->pluck('id');
        ShortLink::query()
            ->where('linkable_type', (new MarketingCampaignRecipient)->getMorphClass())
            ->whereIn('linkable_id', $recipientIds)
            ->delete();
        $campaign->delete();

        return ApiResponse::success(message: 'Campaign deleted.');
    }

    public function launch(Request $request, MarketingCampaign $campaign): JsonResponse
    {
        return ApiResponse::success(new MarketingCampaignResource($this->campaigns->launch($campaign, $request->user()->id)), 'Campaign queued successfully.');
    }

    public function pause(Request $request, MarketingCampaign $campaign): JsonResponse
    {
        return ApiResponse::success(new MarketingCampaignResource($this->campaigns->pause($campaign, $request->user()->id)), 'Campaign paused.');
    }

    public function duplicate(Request $request, MarketingCampaign $campaign): JsonResponse
    {
        return ApiResponse::success(new MarketingCampaignResource($this->campaigns->duplicate($campaign, $request->user()->id)), 'Campaign duplicated.', 201);
    }
}
