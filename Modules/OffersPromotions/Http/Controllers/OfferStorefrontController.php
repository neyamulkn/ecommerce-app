<?php

namespace Modules\OffersPromotions\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Modules\Ecommerce\Http\Resources\StorefrontProductResource;
use Modules\OffersPromotions\Http\Requests\OfferProductIndexRequest;
use Modules\OffersPromotions\Http\Requests\OfferWidgetProductRequest;
use Modules\OffersPromotions\Http\Requests\StorefrontOfferIndexRequest;
use Modules\OffersPromotions\Http\Resources\StorefrontOfferCardResource;
use Modules\OffersPromotions\Services\EcommerceOfferEngine;
use Modules\OffersPromotions\Services\OfferBenefitRegistry;
use Modules\OffersPromotions\Services\OfferStorefrontService;

class OfferStorefrontController extends Controller
{
    public function __construct(
        private readonly OfferStorefrontService $storefront,
        private readonly EcommerceOfferEngine $engine,
        private readonly OfferBenefitRegistry $benefits,
    ) {}

    public function index(StorefrontOfferIndexRequest $request): JsonResponse
    {
        $offers = $this->storefront->paginate($request->validated());

        return ApiResponse::success([
            'items' => StorefrontOfferCardResource::collection($offers->getCollection()),
            'meta' => ApiResponse::paginationMeta($offers),
            'filters' => [
                'benefit_types' => collect($this->benefits->metadata())
                    ->map(fn (array $type): array => [
                        'value' => $type['value'],
                        'label' => $type['label'],
                    ])
                    ->values(),
            ],
        ], 'Offers loaded successfully.')
            ->header('Cache-Control', 'public, max-age=30, s-maxage=60, stale-while-revalidate=120');
    }

    public function show(OfferProductIndexRequest $request, string $slug): JsonResponse
    {
        $offer = $this->storefront->findAvailable($slug);
        $user = $request->user('sanctum') ?? $request->user();
        $customer = $user?->customer;
        abort_unless($this->engine->customerCanUse($offer, $customer), 404);
        $products = $this->storefront->products($offer, $request->validated(), $request);

        $response = ApiResponse::success([
            'offer' => [
                'id' => $offer->id,
                'name' => $offer->name,
                'slug' => $offer->slug,
                'benefit_type' => $offer->benefit_type,
                'sale_mode' => $offer->sale_mode,
                'description' => $offer->description,
                'minimum_purchase' => $offer->minimum_purchase,
                'starts_at' => $offer->starts_at?->toIso8601String(),
                'ends_at' => $offer->ends_at?->toIso8601String(),
                'countdown' => $offer->sale_mode === 'flash'
                    && (bool) data_get($offer->settings, 'show_countdown')
                    && $offer->ends_at !== null,
                'login_required' => $this->engine->requiresLogin($offer, $customer),
            ],
            'products' => StorefrontProductResource::collection(collect($products->items()))->resolve($request),
            'pagination' => [
                'current_page' => $products->currentPage(),
                'last_page' => $products->lastPage(),
                'per_page' => $products->perPage(),
                'from' => $products->firstItem(),
                'to' => $products->lastItem(),
                'total' => $products->total(),
            ],
            ...($request->boolean('include_filters') ? ['filters' => $this->storefront->filterOptions($offer)] : []),
        ], 'Offer products loaded successfully.');

        return $response->header('Cache-Control', $this->cacheControl($offer->customer_scope, $user));
    }

    public function items(OfferWidgetProductRequest $request, string $slug): JsonResponse
    {
        $offer = $this->storefront->findAvailable($slug);
        $user = $request->user('sanctum') ?? $request->user();
        $customer = $user?->customer;
        abort_unless($this->engine->customerCanUse($offer, $customer), 404);
        $products = $this->storefront->widgetProducts($offer, $request->validated(), $request);

        $response = ApiResponse::success([
            'offer' => [
                'id' => $offer->id,
                'name' => $offer->name,
                'slug' => $offer->slug,
                'login_required' => $this->engine->requiresLogin($offer, $customer),
            ],
            'items' => StorefrontProductResource::collection($products)->resolve($request),
        ], 'Offer products loaded successfully.');

        return $response->header('Cache-Control', $this->cacheControl($offer->customer_scope, $user));
    }

    private function cacheControl(string $customerScope, mixed $user): string
    {
        return ! $user && $customerScope === 'everyone'
            ? 'public, max-age=30, s-maxage=60, stale-while-revalidate=120'
            : 'private, no-store';
    }
}
