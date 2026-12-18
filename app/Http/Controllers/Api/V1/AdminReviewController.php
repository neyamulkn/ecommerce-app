<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\Admin\ReviewBulkActionRequest;
use App\Http\Requests\Admin\ReviewIndexRequest;
use App\Http\Requests\Admin\ReviewReplyRequest;
use App\Http\Requests\Admin\ReviewStatusRequest;
use App\Http\Resources\AdminReviewResource;
use App\Models\Review;
use App\Services\AdminReviewService;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;

class AdminReviewController extends Controller
{
    public function __construct(private readonly AdminReviewService $reviews) {}

    public function index(ReviewIndexRequest $request): JsonResponse
    {
        $page = $this->reviews->paginate($request->validated());
        $this->reviews->attachSubjects($page->getCollection());

        return ApiResponse::success([
            'items' => AdminReviewResource::collection($page->items()),
            'meta' => ApiResponse::paginationMeta($page),
            'modules' => $this->reviews->modules(),
        ]);
    }

    public function show(Review $review): JsonResponse
    {
        $review->load('images');
        $this->reviews->attachSubjects([$review]);

        return ApiResponse::success(new AdminReviewResource($review));
    }

    public function status(ReviewStatusRequest $request, Review $review): JsonResponse
    {
        $this->reviews->status($review, $request->validated('status'), $request->user()->id);

        return ApiResponse::success(null, 'Review status updated.');
    }

    public function reply(ReviewReplyRequest $request, Review $review): JsonResponse
    {
        $this->reviews->reply($review, $request->validated('reply'), $request->user()->id);

        return ApiResponse::success(null, 'Review reply saved.');
    }

    public function destroy(Review $review): JsonResponse
    {
        $this->reviews->delete($review);

        return ApiResponse::success(null, 'Review deleted.');
    }

    public function bulkAction(ReviewBulkActionRequest $request): JsonResponse
    {
        return ApiResponse::success($this->reviews->bulkAction($request->validated(), $request->user()->id), 'Selected reviews updated.');
    }
}
