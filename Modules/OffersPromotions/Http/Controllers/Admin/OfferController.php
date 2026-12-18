<?php

namespace Modules\OffersPromotions\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Modules\Ecommerce\Services\EcommerceSettingsService;
use Modules\Ecommerce\Services\EcommerceTargetSearchService;
use Modules\MultiVendor\Models\Seller;
use Modules\OffersPromotions\Http\Requests\OfferIndexRequest;
use Modules\OffersPromotions\Http\Requests\OfferSellerIndexRequest;
use Modules\OffersPromotions\Http\Requests\OfferUsageIndexRequest;
use Modules\OffersPromotions\Http\Requests\SaveUnifiedOfferRequest;
use Modules\OffersPromotions\Http\Requests\UpdateOfferStatusRequest;
use Modules\OffersPromotions\Http\Resources\OfferResource;
use Modules\OffersPromotions\Models\Offer;
use Modules\OffersPromotions\Services\OfferBenefitRegistry;
use Modules\OffersPromotions\Services\OfferDetailsReadService;
use Modules\OffersPromotions\Services\OfferService;
use Modules\OffersPromotions\Services\OfferStorefrontService;
use Modules\OffersPromotions\Services\OfferUsageReadService;
use Modules\OffersPromotions\Services\SellerOfferAvailability;

class OfferController extends Controller
{
    public function __construct(
        private readonly OfferService $offers,
        private readonly EcommerceTargetSearchService $targetSearch,
        private readonly OfferBenefitRegistry $benefits,
        private readonly OfferStorefrontService $storefront,
        private readonly OfferDetailsReadService $details,
        private readonly OfferUsageReadService $usageRead,
        private readonly SellerOfferAvailability $sellerOffers,
        private readonly EcommerceSettingsService $ecommerceSettings,
    ) {}

    public function index(OfferIndexRequest $request): JsonResponse
    {
        $items = $this->offers->paginate($request->validated());

        return ApiResponse::paginated($items, OfferResource::collection($items));
    }

    public function metadata(): JsonResponse
    {
        return ApiResponse::success([
            'features' => [
                ...config('offers-promotions.features', []),
                'seller_submissions' => $this->sellerOffers->enabled(),
            ],
            'benefit_types' => $this->benefits->metadata(),
            'sale_modes' => config('offers-promotions.sale_modes', []),
            'payment_methods' => $this->ecommerceSettings->checkoutPaymentMethods()
                ->map(fn ($method): array => ['value' => $method->key, 'label' => $method->name])
                ->values()->all(),
            'statuses' => [
                ['value' => 'draft', 'label' => 'Draft'],
                ['value' => 'active', 'label' => 'Active'],
                ['value' => 'paused', 'label' => 'Paused'],
            ],
            'display_statuses' => [
                ['value' => 'draft', 'label' => 'Draft'],
                ['value' => 'scheduled', 'label' => 'Scheduled'],
                ['value' => 'active', 'label' => 'Active'],
                ['value' => 'paused', 'label' => 'Paused'],
                ['value' => 'ended', 'label' => 'Ended'],
            ],
        ]);
    }

    public function options(Request $request): JsonResponse
    {
        $data = $request->validate([
            'search' => ['nullable', 'string', 'max:100'],
            'selected_id' => ['nullable', 'integer', Rule::exists('offers', 'id')],
            'limit' => ['nullable', 'integer', 'min:1', 'max:50'],
        ]);
        $selectedId = (int) ($data['selected_id'] ?? 0);
        $search = trim((string) ($data['search'] ?? ''));

        $offers = Offer::query()
            ->select(['id', 'name', 'slug', 'benefit_type', 'sale_mode', 'status'])
            ->where(function ($query) use ($selectedId): void {
                $query->where('status', 'active');
                if ($selectedId > 0) {
                    $query->orWhereKey($selectedId);
                }
            })
            ->when($search !== '', fn ($query) => $query->where(fn ($query) => $query
                ->where('name', 'like', $search.'%')
                ->orWhere('slug', 'like', $search.'%')))
            ->orderBy('name')
            ->orderBy('id')
            ->limit((int) ($data['limit'] ?? 30))
            ->get()
            ->map(fn (Offer $offer): array => [
                'id' => $offer->id,
                'title' => $offer->name,
                'description' => config("offers-promotions.benefit_types.{$offer->benefit_type}.label", ucfirst(str_replace('_', ' ', $offer->benefit_type))).' · '.ucfirst($offer->status),
                'slug' => $offer->slug,
            ]);

        return ApiResponse::success($offers);
    }

    public function targetOptions(Request $request): JsonResponse
    {
        $data = $request->validate([
            'type' => ['required', 'in:categories,collections,audiences,sellers'],
            'search' => ['nullable', 'string', 'max:100'],
            'selected_ids' => ['sometimes', 'array', 'max:5000'],
            'selected_ids.*' => ['integer', 'min:1'],
        ]);

        if ($data['type'] === 'sellers') {
            $search = trim((string) ($data['search'] ?? ''));
            $selectedIds = array_slice($data['selected_ids'] ?? [], 0, 500);
            $query = Seller::query()->select(['id', 'display_name'])->where('status', 'active')
                ->when($search !== '', fn ($query) => $query->where('display_name', 'like', $search.'%'));
            $records = $query->orderBy('display_name')->limit(30)->get();
            if ($selectedIds !== []) {
                $records = $records->merge(Seller::query()
                    ->select(['id', 'display_name'])
                    ->where('status', 'active')
                    ->whereIn('id', $selectedIds)
                    ->get())->unique('id');
            }

            return ApiResponse::success($records->map(fn (Seller $seller): array => [
                'id' => $seller->id,
                'title' => $seller->display_name,
            ])->values()->all());
        }

        return ApiResponse::success($this->targetSearch->options(
            $data['type'],
            $data['search'] ?? '',
            $data['selected_ids'] ?? [],
        ));
    }

    public function targetRecords(Request $request): JsonResponse
    {
        $data = $request->validate([
            'type' => ['required', 'in:products,customers'],
            'search' => ['nullable', 'string', 'max:100'],
            'category_id' => [
                'nullable',
                'integer',
                Rule::exists('categories', 'id')->where('module_key', 'ecommerce'),
            ],
            'selected_only' => ['sometimes', 'boolean'],
            'selected_ids' => ['sometimes', 'array', 'max:5000'],
            'selected_ids.*' => ['integer', 'min:1'],
            'offer_id' => ['nullable', 'integer', Rule::exists('offers', 'id')],
            'cursor' => ['nullable', 'string', 'max:1000'],
        ]);
        $items = filled($data['offer_id'] ?? null) && $data['type'] === 'products'
            ? $this->storefront->catalogRecords(Offer::query()->findOrFail($data['offer_id']), $data)
            : $this->targetSearch->records($data);

        return ApiResponse::paginated($items, $items->items());
    }

    public function store(SaveUnifiedOfferRequest $request): JsonResponse
    {
        return ApiResponse::success(
            new OfferResource($this->offers->save(new Offer, $request->validated())),
            'Offer created.',
            201,
        );
    }

    public function show(Offer $offer): JsonResponse
    {
        return ApiResponse::success(new OfferResource($offer->load('targets')));
    }

    public function summary(Offer $offer): JsonResponse
    {
        return ApiResponse::success(new OfferResource(
            $this->details->summary($offer, $this->sellerOffers->enabled()),
        ));
    }

    public function sellers(OfferSellerIndexRequest $request, Offer $offer): JsonResponse
    {
        abort_unless($this->sellerOffers->enabled(), 404);
        $sellers = $this->details->sellers($offer, $request->validated());

        return ApiResponse::paginated($sellers, $sellers->items());
    }

    public function usages(OfferUsageIndexRequest $request, Offer $offer): JsonResponse
    {
        $listing = $this->usageRead->listing($offer, $request->validated());

        return ApiResponse::success([
            'items' => $listing['paginator']->items(),
            'meta' => ApiResponse::paginationMeta($listing['paginator']),
            'summary' => $listing['summary'],
        ]);
    }

    public function update(SaveUnifiedOfferRequest $request, Offer $offer): JsonResponse
    {
        return ApiResponse::success(
            new OfferResource($this->offers->save($offer, $request->validated())),
            'Offer updated.',
        );
    }

    public function updateStatus(UpdateOfferStatusRequest $request, Offer $offer): JsonResponse
    {
        return ApiResponse::success(
            new OfferResource($this->offers->updateStatus($offer, $request->validated('status'))),
            'Offer status updated.',
        );
    }

    public function destroy(Offer $offer): JsonResponse
    {
        $offer->delete();

        return ApiResponse::success(null, 'Offer removed.');
    }
}
