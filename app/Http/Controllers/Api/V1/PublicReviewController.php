<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\PublicReviewRequest;
use App\Http\Resources\PublicReviewResource;
use App\Services\ReviewService;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class PublicReviewController extends Controller
{
    public function __construct(private readonly ReviewService $reviews) {}

    /** Approved reviews plus the rating summary for one record: GET /reviews/{module}/{reference}. */
    public function index(Request $request, string $module, string $reference): JsonResponse
    {
        $reviewable = $this->reviews->resolve($module, $reference);

        abort_if($reviewable === null, 404, 'Nothing to review here.');

        $page = $this->reviews->paginate($reviewable, $module, $request);

        return response()->json([
            'success' => true,
            'message' => 'Reviews loaded successfully.',
            'data' => PublicReviewResource::collection($page->items()),
            'summary' => $this->reviews->summary($reviewable, $module),
            'meta' => [
                'current_page' => $page->currentPage(),
                'last_page' => $page->lastPage(),
                'per_page' => $page->perPage(),
                'total' => $page->total(),
            ],
        ]);
    }

    /** Submit a review: POST /reviews/{module}/{reference}. It waits for approval unless REVIEWS_AUTO_APPROVE is on. */
    public function store(PublicReviewRequest $request, string $module, string $reference): JsonResponse
    {
        $reviewable = $this->reviews->resolve($module, $reference);

        abort_if($reviewable === null, 404, 'Nothing to review here.');

        if ($this->reviews->alreadyReviewed($reviewable, $request->validated('email'))) {
            return response()->json([
                'success' => false,
                'message' => 'You have already reviewed this.',
                'errors' => ['email' => ['You have already reviewed this.']],
            ], 422);
        }

        $review = $this->reviews->submit($reviewable, $module, $request->validated(), $request);

        return ApiResponse::success(
            ['id' => $review->id, 'status' => $review->status],
            $review->status === 'approved' ? 'Thanks for your review!' : 'Thanks! Your review will appear once it is approved.',
            201,
        );
    }
}
