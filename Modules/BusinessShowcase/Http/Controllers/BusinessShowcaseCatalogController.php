<?php

namespace Modules\BusinessShowcase\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Modules\BusinessShowcase\Http\Requests\BusinessShowcaseCatalogRequest;
use Modules\BusinessShowcase\Http\Requests\BusinessShowcaseProductReviewRequest;
use Modules\BusinessShowcase\Http\Resources\BusinessShowcaseCatalogProductResource;
use Modules\BusinessShowcase\Http\Resources\BusinessShowcaseProductReviewResource;
use Modules\BusinessShowcase\Services\BusinessShowcaseCatalogService;

class BusinessShowcaseCatalogController extends Controller
{
    public function __construct(private readonly BusinessShowcaseCatalogService $catalogService) {}

    public function index(BusinessShowcaseCatalogRequest $request): JsonResponse
    {
        $products = $this->catalogService->paginate($request->validated());

        return ApiResponse::success([
            'items' => BusinessShowcaseCatalogProductResource::collection($products->getCollection()),
            'meta' => ApiResponse::paginationMeta($products),
            'filters' => $this->catalogService->filters(),
        ], 'Products loaded successfully.');
    }

    public function categories(): JsonResponse
    {
        return ApiResponse::success([
            'items' => $this->catalogService->categories(),
        ], 'Product categories loaded successfully.');
    }

    public function show(string $slug): JsonResponse
    {
        $product = $this->catalogService->details($slug);
        $related = $this->catalogService->related($product);
        $reviews = $this->catalogService->reviews($product);

        return ApiResponse::success([
            'product' => new BusinessShowcaseCatalogProductResource($product),
            'reviews' => BusinessShowcaseProductReviewResource::collection($reviews->getCollection()),
            'reviews_meta' => ApiResponse::paginationMeta($reviews),
            'related_products' => BusinessShowcaseCatalogProductResource::collection($related),
        ], 'Product details loaded successfully.');
    }

    public function productReviews(string $slug): JsonResponse
    {
        $product = $this->catalogService->details($slug);
        $reviews = $this->catalogService->reviews($product);

        return ApiResponse::success([
            'items' => BusinessShowcaseProductReviewResource::collection($reviews->getCollection()),
            'meta' => ApiResponse::paginationMeta($reviews),
        ], 'Product reviews loaded successfully.');
    }

    public function review(BusinessShowcaseProductReviewRequest $request, string $slug): JsonResponse
    {
        $product = $this->catalogService->details($slug);
        $this->catalogService->submitReview($product, $request->safe()->only([
            'reviewer_name',
            'reviewer_email',
            'rating',
            'review',
        ]));

        return ApiResponse::success(null, 'Thank you. Your review will appear after approval.', 201);
    }
}
