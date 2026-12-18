<?php

namespace Modules\BusinessShowcase\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Modules\BusinessShowcase\Models\BusinessShowcaseProductReview;
use Modules\BusinessShowcase\Services\BusinessShowcaseProductReviewService;

class BusinessShowcaseProductReviewController extends Controller
{
    public function __construct(private readonly BusinessShowcaseProductReviewService $reviews) {}

    public function index(Request $request): JsonResponse
    {
        $paginator = $this->reviews->paginate($request->only(['search', 'status', 'per_page']));

        return ApiResponse::success([
            'items' => collect($paginator->items())->map(fn (BusinessShowcaseProductReview $review) => [
                'id' => $review->id,
                'reviewer_name' => $review->reviewer_name,
                'reviewer_email' => $review->reviewer_email,
                'rating' => $review->rating,
                'review' => $review->review,
                'status' => $review->status,
                'created_at' => $review->created_at?->toDateTimeString(),
                'product' => $review->product ? [
                    'id' => $review->product->id,
                    'name' => $review->product->name,
                    'slug' => $review->product->slug,
                    'thumbnail' => $review->product->thumbnail,
                ] : null,
            ])->values(),
            'meta' => ApiResponse::paginationMeta($paginator),
            'counts' => $this->reviews->counts(),
        ], 'Reviews loaded successfully.');
    }

    public function status(Request $request, BusinessShowcaseProductReview $businessShowcaseProductReview): JsonResponse
    {
        $validated = $request->validate(['status' => ['required', Rule::in(['pending', 'approved', 'rejected'])]]);

        return ApiResponse::success(
            $this->reviews->updateStatus($businessShowcaseProductReview, $validated['status']),
            'Review status updated successfully.'
        );
    }

    public function destroy(BusinessShowcaseProductReview $businessShowcaseProductReview): JsonResponse
    {
        $this->reviews->delete($businessShowcaseProductReview);

        return ApiResponse::success(null, 'Review deleted successfully.');
    }
}
