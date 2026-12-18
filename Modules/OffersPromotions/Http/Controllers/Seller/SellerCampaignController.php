<?php

namespace Modules\OffersPromotions\Http\Controllers\Seller;

use App\Http\Controllers\Controller;
use App\Support\ApiResponse;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Pagination\Cursor;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Modules\Ecommerce\Http\Resources\EcommerceCouponResource;
use Modules\Ecommerce\Models\EcommerceCoupon;
use Modules\Ecommerce\Models\EcommerceProduct;
use Modules\Ecommerce\Services\EcommerceSettingsService;
use Modules\MultiVendor\Services\SellerCommercialEntitlementGuard;
use Modules\MultiVendor\Services\SellerEntitlementService;
use Modules\MultiVendor\Services\SellerPortalAccountService;
use Modules\OffersPromotions\Http\Requests\ListSellerMarketplaceCampaignRequest;
use Modules\OffersPromotions\Http\Requests\SaveOfferItemRequest;
use Modules\OffersPromotions\Http\Requests\SaveSellerCouponRequest;
use Modules\OffersPromotions\Http\Requests\SaveSellerUnifiedOfferRequest;
use Modules\OffersPromotions\Http\Requests\SellerCampaignProductOptionRequest;
use Modules\OffersPromotions\Http\Resources\OfferItemResource;
use Modules\OffersPromotions\Models\Offer;
use Modules\OffersPromotions\Models\OfferItem;
use Modules\OffersPromotions\Services\OfferBenefitRegistry;
use Modules\OffersPromotions\Services\OfferItemService;
use Modules\OffersPromotions\Services\SellerCouponService;
use Modules\OffersPromotions\Services\SellerOfferService;

class SellerCampaignController extends Controller
{
    public function __construct(
        private readonly SellerPortalAccountService $accounts,
        private readonly SellerEntitlementService $entitlements,
        private readonly SellerCommercialEntitlementGuard $guard,
        private readonly OfferItemService $items,
        private readonly SellerOfferService $sellerOffers,
        private readonly SellerCouponService $sellerCoupons,
        private readonly OfferBenefitRegistry $benefits,
        private readonly EcommerceSettingsService $ecommerceSettings,
    ) {}

    public function offerMetadata(): JsonResponse
    {
        return ApiResponse::success([
            'benefit_types' => $this->benefits->metadata(),
            'sale_modes' => config('offers-promotions.sale_modes', []),
            'payment_methods' => $this->ecommerceSettings->checkoutPaymentMethods()
                ->map(fn ($method): array => ['value' => $method->key, 'label' => $method->name])
                ->values()->all(),
        ]);
    }

    public function offers(Request $request): JsonResponse
    {
        $seller = $this->accounts->activeSeller($request->user('seller'));
        $filters = $request->validate([
            'search' => ['nullable', 'string', 'max:100'],
            'status' => ['nullable', 'in:draft,active,paused'],
            'cursor' => ['nullable', 'string', 'max:1000'],
            'per_page' => ['nullable', 'integer', 'min:5', 'max:50'],
        ]);
        $search = trim((string) ($filters['search'] ?? ''));
        $page = Offer::query()
            ->select([
                'id', 'name', 'slug', 'benefit_type', 'sale_mode', 'status', 'discount_type', 'discount_value',
                'pricing_mode', 'fixed_offer_price', 'minimum_offer_price', 'maximum_offer_price',
                'starts_at', 'ends_at', 'allow_coupons', 'settings', 'created_at',
            ])
            ->where('created_by_type', 'seller')
            ->where('created_by_id', $seller->id)
            ->when($search !== '', fn (Builder $query) => $query->where(fn (Builder $query) => $query
                ->where('name', 'like', $search.'%')
                ->orWhere('slug', 'like', $search.'%')))
            ->when(filled($filters['status'] ?? null), fn (Builder $query) => $query->where('status', $filters['status']))
            ->withCount(['items as product_count' => fn (Builder $query) => $query->where('status', 'approved')])
            ->orderByDesc('id')
            ->cursorPaginate(min(50, max(5, (int) ($filters['per_page'] ?? 20))));

        return ApiResponse::paginated($page, collect($page->items())->map(fn (Offer $offer): array => [
            ...$offer->only([
                'id', 'name', 'slug', 'benefit_type', 'sale_mode', 'status', 'discount_type', 'discount_value',
                'pricing_mode', 'fixed_offer_price', 'minimum_offer_price', 'maximum_offer_price',
                'allow_coupons', 'settings',
            ]),
            'display_status' => $offer->status === 'active' && $offer->starts_at?->isFuture()
                ? 'scheduled'
                : ($offer->status === 'active' && $offer->ends_at?->isPast() ? 'ended' : $offer->status),
            'starts_at' => $offer->starts_at?->toISOString(),
            'ends_at' => $offer->ends_at?->toISOString(),
            'product_count' => (int) $offer->product_count,
        ])->all());
    }

    public function storeOffer(SaveSellerUnifiedOfferRequest $request): JsonResponse
    {
        $seller = $this->accounts->activeSeller($request->user('seller'));

        return ApiResponse::success(
            $this->offerPayload($this->sellerOffers->create($seller, $request->validated())),
            'Offer rules saved. Add products before activating.',
            201,
        );
    }

    public function showOffer(Request $request, Offer $offer): JsonResponse
    {
        $seller = $this->accounts->activeSeller($request->user('seller'));

        return ApiResponse::success($this->offerPayload($this->sellerOffers->owned($seller, $offer)->load('targets')));
    }

    public function updateOffer(SaveSellerUnifiedOfferRequest $request, Offer $offer): JsonResponse
    {
        $seller = $this->accounts->activeSeller($request->user('seller'));

        return ApiResponse::success(
            $this->offerPayload($this->sellerOffers->update($seller, $offer, $request->validated())),
            'Offer updated.',
        );
    }

    public function updateOfferStatus(Request $request, Offer $offer): JsonResponse
    {
        $seller = $this->accounts->activeSeller($request->user('seller'));
        $data = $request->validate(['status' => ['required', 'in:draft,active,paused']]);

        return ApiResponse::success(
            $this->offerPayload($this->sellerOffers->updateStatus($seller, $offer, $data['status'])),
            'Offer status updated.',
        );
    }

    public function destroyOffer(Request $request, Offer $offer): JsonResponse
    {
        $seller = $this->accounts->activeSeller($request->user('seller'));
        $this->sellerOffers->owned($seller, $offer)->delete();

        return ApiResponse::success(null, 'Offer removed.');
    }

    public function coupons(Request $request): JsonResponse
    {
        $seller = $this->accounts->activeSeller($request->user('seller'));
        $filters = $request->validate([
            'search' => ['nullable', 'string', 'max:100'],
            'status' => ['nullable', 'in:active,inactive'],
            'cursor' => ['nullable', 'string', 'max:1000'],
            'per_page' => ['nullable', 'integer', 'min:5', 'max:50'],
        ]);
        $search = trim((string) ($filters['search'] ?? ''));
        $page = EcommerceCoupon::query()
            ->select([
                'id', 'code', 'name', 'type', 'currency', 'value', 'minimum_purchase',
                'maximum_discount', 'usage_limit', 'uses_per_customer', 'is_active',
                'starts_at', 'ends_at', 'created_at',
            ])
            ->addSelect(['used_count' => DB::table('ecommerce_coupon_usages')
                ->selectRaw('count(*)')
                ->whereColumn('coupon_id', 'ecommerce_coupons.id')
                ->whereNull('released_at')])
            ->where('created_by_type', 'seller')
            ->where('created_by_id', $seller->id)
            ->when($search !== '', fn (Builder $query) => $query->where(fn (Builder $query) => $query
                ->where('code', 'like', $search.'%')
                ->orWhere('name', 'like', $search.'%')))
            ->when(filled($filters['status'] ?? null), fn (Builder $query) => $query
                ->where('is_active', $filters['status'] === 'active'))
            ->orderByDesc('id')
            ->cursorPaginate(min(50, max(5, (int) ($filters['per_page'] ?? 20))));

        return ApiResponse::paginated($page, EcommerceCouponResource::collection($page));
    }

    public function showCoupon(Request $request, EcommerceCoupon $coupon): JsonResponse
    {
        $seller = $this->accounts->activeSeller($request->user('seller'));

        return ApiResponse::success(new EcommerceCouponResource(
            $this->sellerCoupons->owned($seller, $coupon)->load('targets'),
        ));
    }

    public function storeCoupon(SaveSellerCouponRequest $request): JsonResponse
    {
        $seller = $this->accounts->activeSeller($request->user('seller'));

        return ApiResponse::success(
            new EcommerceCouponResource($this->sellerCoupons->create($seller, $request->validated())),
            'Coupon saved as inactive. Activate it when ready.',
            201,
        );
    }

    public function updateCoupon(
        SaveSellerCouponRequest $request,
        EcommerceCoupon $coupon,
    ): JsonResponse {
        $seller = $this->accounts->activeSeller($request->user('seller'));

        return ApiResponse::success(
            new EcommerceCouponResource($this->sellerCoupons->update($seller, $coupon, $request->validated())),
            'Coupon updated.',
        );
    }

    public function updateCouponStatus(Request $request, EcommerceCoupon $coupon): JsonResponse
    {
        $seller = $this->accounts->activeSeller($request->user('seller'));
        $data = $request->validate(['is_active' => ['required', 'boolean']]);
        $coupon = $this->sellerCoupons->updateStatus($seller, $coupon, (bool) $data['is_active']);

        return ApiResponse::success(
            new EcommerceCouponResource($coupon),
            $coupon->is_active ? 'Coupon activated.' : 'Coupon deactivated.',
        );
    }

    public function destroyCoupon(Request $request, EcommerceCoupon $coupon): JsonResponse
    {
        $seller = $this->accounts->activeSeller($request->user('seller'));
        $this->sellerCoupons->owned($seller, $coupon)->delete();

        return ApiResponse::success(null, 'Coupon removed. Existing orders are unchanged.');
    }

    public function couponCategoryOptions(Request $request): JsonResponse
    {
        $seller = $this->accounts->activeSeller($request->user('seller'));

        $items = DB::table('categories as categories')
            ->join('ecommerce_product_categories as pivot', 'pivot.category_id', '=', 'categories.id')
            ->join('ecommerce_products as products', 'products.id', '=', 'pivot.product_id')
            ->where('categories.module_key', 'ecommerce')
            ->where('products.seller_id', $seller->id)
            ->whereNull('products.deleted_at')
            ->select('categories.id', 'categories.name as title')
            ->distinct()
            ->orderBy('categories.name')
            ->limit(250)
            ->get();

        return ApiResponse::success($items);
    }

    public function couponProductRecords(Request $request): JsonResponse
    {
        $seller = $this->accounts->activeSeller($request->user('seller'));
        $data = $request->validate([
            'type' => ['required', Rule::in(['products'])],
            'search' => ['nullable', 'string', 'max:100'],
            'category_id' => ['nullable', 'integer', Rule::exists('categories', 'id')->where('module_key', 'ecommerce')],
            'selected_only' => ['sometimes', 'boolean'],
            'selected_ids' => ['sometimes', 'array', 'max:5000'],
            'selected_ids.*' => ['integer', 'min:1'],
            'cursor' => ['nullable', 'string', 'max:1000'],
        ]);
        $search = trim((string) ($data['search'] ?? ''));
        $query = EcommerceProduct::query()
            ->select(['id', 'title', 'sku', 'regular_price', 'sale_price'])
            ->where('seller_id', $seller->id)
            ->where('status', 'published')
            ->where('visibility', 'public')
            ->with(['categories:id,name'])
            ->when($search !== '', function (Builder $query) use ($search): void {
                $query->where(function (Builder $query) use ($search): void {
                    $query->where('title', 'like', $search.'%')->orWhere('sku', $search);
                    if (ctype_digit($search)) {
                        $query->orWhereKey((int) $search);
                    }
                });
            })
            ->when(filled($data['category_id'] ?? null), fn (Builder $query) => $query->whereHas(
                'categories',
                fn (Builder $query) => $query->whereKey((int) $data['category_id']),
            ));
        if (! empty($data['selected_only'])) {
            $query->whereIn('id', $data['selected_ids'] ?? []);
        }
        $page = $query->orderBy('id')->cursorPaginate(
            perPage: 30,
            cursor: filled($data['cursor'] ?? null) ? Cursor::fromEncoded($data['cursor']) : null,
        );
        $page->getCollection()->transform(fn (EcommerceProduct $product): array => [
            'id' => $product->id,
            'title' => $product->title,
            'sku' => $product->sku,
            'category_name' => $product->categories
                ->sortByDesc(fn ($category): bool => (bool) $category->pivot?->is_primary)
                ->first()?->name,
            'regular_price' => $product->regular_price,
            'sale_price' => $product->sale_price,
        ]);

        return ApiResponse::paginated($page, $page->items());
    }

    public function offerItems(Request $request, Offer $offer): JsonResponse
    {
        $seller = $this->accounts->activeSeller($request->user('seller'));
        $offer = $this->sellerOffers->owned($seller, $offer);
        $filters = $request->validate([
            'search' => ['nullable', 'string', 'max:100'],
            'cursor' => ['nullable', 'string', 'max:1000'],
            'per_page' => ['nullable', 'integer', 'min:5', 'max:50'],
        ]);
        $items = $this->items->paginate($offer, $filters);

        return ApiResponse::paginated($items, OfferItemResource::collection($items));
    }

    public function saveOfferItem(SaveOfferItemRequest $request, Offer $offer): JsonResponse
    {
        $seller = $this->accounts->activeSeller($request->user('seller'));
        $offer = $this->sellerOffers->owned($seller, $offer);
        $item = $this->items->save(
            $offer,
            $request->validated(),
            $request->user('seller')->id,
            $seller->id,
        )->load(['product', 'variant']);

        return ApiResponse::success(new OfferItemResource($item), 'Product added to the offer.', 201);
    }

    public function destroyOfferItem(Request $request, Offer $offer, OfferItem $item): JsonResponse
    {
        $seller = $this->accounts->activeSeller($request->user('seller'));
        $offer = $this->sellerOffers->owned($seller, $offer);
        abort_unless((int) $item->seller_id === (int) $seller->id, 404);
        $this->items->remove($offer, $item);

        return ApiResponse::success(null, 'Offer product removed.');
    }

    public function overview(Request $request): JsonResponse
    {
        $seller = $this->accounts->activeSeller($request->user('seller'));
        $values = $this->entitlements->values($seller);

        return ApiResponse::success([
            'limits' => [
                'offers' => $this->usage(
                    Offer::withoutGlobalScopes()
                        ->where('created_by_type', 'seller')
                        ->where('created_by_id', $seller->id)
                        ->where('status', 'active')
                        ->whereNull('deleted_at')
                        ->count(),
                    $values['offer_creation_limit'] ?? null,
                ),
                'coupons' => $this->usage(
                    DB::table('ecommerce_coupons')
                        ->where('created_by_type', 'seller')
                        ->where('created_by_id', $seller->id)
                        ->where('is_active', true)
                        ->whereNull('deleted_at')
                        ->count(),
                    $values['coupon_creation_limit'] ?? null,
                ),
            ],
            'campaign_participation' => $this->entitlements->allowed(
                $seller,
                'campaign_participation',
                true,
            ),
        ]);
    }

    public function marketplace(ListSellerMarketplaceCampaignRequest $request): JsonResponse
    {
        $seller = $this->accounts->activeSeller($request->user('seller'));
        $filters = $request->validated();
        $search = trim((string) ($filters['search'] ?? ''));
        $page = Offer::query()
            ->select([
                'id', 'name', 'slug', 'benefit_type', 'sale_mode', 'status', 'pricing_mode', 'discount_type',
                'discount_value', 'minimum_offer_price', 'maximum_offer_price',
                'starts_at', 'ends_at', 'approval_required', 'settings',
            ])
            ->where('seller_participation', true)
            ->where('participation_required', true)
            ->where(function (Builder $query) use ($seller): void {
                $query->where('settings->seller_participation_mode', 'open')
                    ->orWhere(function (Builder $query) use ($seller): void {
                        $query->where('settings->seller_participation_mode', 'selected')
                            ->whereHas('targets', fn (Builder $query) => $query
                                ->where('scope', 'seller')
                                ->where('target_type', 'seller')
                                ->where('target_id', $seller->id)
                                ->where('is_exclusion', false));
                    });
            })
            ->where(function (Builder $query): void {
                $query->whereNull('settings->submission_deadline')
                    ->orWhere('settings->submission_deadline', '>=', now()->toDateTimeString());
            })
            ->where('status', 'active')
            ->where(fn (Builder $query) => $query->whereNull('starts_at')->orWhere('starts_at', '<=', now()))
            ->where(fn (Builder $query) => $query->whereNull('ends_at')->orWhere('ends_at', '>', now()))
            ->when($search !== '', fn (Builder $query) => $query->where('name', 'like', $search.'%'))
            ->withCount(['items as submitted_products_count' => fn (Builder $query) => $query
                ->where('seller_id', $seller->id)
                ->whereIn('status', ['pending', 'approved', 'paused', 'rejected'])])
            ->orderBy('starts_at')
            ->orderBy('id')
            ->cursorPaginate(min(50, max(5, (int) ($filters['per_page'] ?? 20))));

        return ApiResponse::paginated($page, collect($page->items())->map(fn (Offer $offer): array => [
            'id' => $offer->id,
            'name' => $offer->name,
            'benefit_type' => $offer->benefit_type,
            'sale_mode' => $offer->sale_mode,
            'pricing_mode' => $offer->pricing_mode,
            'discount_type' => $offer->discount_type,
            'discount_value' => (float) $offer->discount_value,
            'minimum_offer_price' => $offer->minimum_offer_price !== null ? (float) $offer->minimum_offer_price : null,
            'maximum_offer_price' => $offer->maximum_offer_price !== null ? (float) $offer->maximum_offer_price : null,
            'starts_at' => $offer->starts_at?->toISOString(),
            'ends_at' => $offer->ends_at?->toISOString(),
            'approval_required' => (bool) $offer->approval_required,
            'settings' => $offer->settings ?? [],
            'submitted_products_count' => (int) $offer->submitted_products_count,
        ])->all());
    }

    public function marketplaceItems(Request $request, Offer $offer): JsonResponse
    {
        $seller = $this->accounts->activeSeller($request->user('seller'));
        abort_unless($offer->seller_participation && $offer->participation_required, 404);
        $filters = $request->validate([
            'cursor' => ['nullable', 'string', 'max:1000'],
            'per_page' => ['nullable', 'integer', 'min:5', 'max:50'],
        ]);
        $items = $this->items->paginate($offer, [
            ...$filters,
            'seller_id' => $seller->id,
        ]);

        return ApiResponse::paginated($items, OfferItemResource::collection($items));
    }

    public function productOptions(SellerCampaignProductOptionRequest $request): JsonResponse
    {
        $seller = $this->accounts->activeSeller($request->user('seller'));
        $filters = $request->validated();
        $search = trim((string) ($filters['search'] ?? ''));

        return ApiResponse::success(EcommerceProduct::query()
            ->where('seller_id', $seller->id)
            ->where('status', 'published')
            ->where('visibility', 'public')
            ->when($search !== '', fn (Builder $query) => $query->where(fn (Builder $query) => $query
                ->where('title', 'like', $search.'%')
                ->orWhere('sku', 'like', $search.'%')))
            ->when(isset($filters['selected_id']) && $search === '', fn (Builder $query) => $query->whereKey($filters['selected_id']))
            ->with(['variants' => fn ($query) => $query
                ->select(['id', 'product_id', 'sku', 'regular_price', 'sale_price', 'stock', 'is_active'])
                ->where('is_active', true)])
            ->orderBy('title')
            ->limit(20)
            ->get([
                'id', 'title', 'sku', 'regular_price', 'sale_price', 'stock',
                'manage_stock', 'allow_backorders',
            ])
            ->map(fn (EcommerceProduct $product): array => [
                'id' => $product->id,
                'name' => $product->title,
                'description' => $product->sku ?: 'No SKU',
                'regular_price' => (float) $product->regular_price,
                'sale_price' => $product->sale_price !== null ? (float) $product->sale_price : null,
                'stock' => (int) $product->stock,
                'stock_tracked' => (bool) $product->manage_stock,
                'allow_backorders' => (bool) $product->allow_backorders,
                'variants' => $product->variants->map(fn ($variant): array => [
                    'id' => $variant->id,
                    'sku' => $variant->sku,
                    'regular_price' => (float) $variant->regular_price,
                    'sale_price' => $variant->sale_price !== null ? (float) $variant->sale_price : null,
                    'stock' => (int) $variant->stock,
                    'stock_tracked' => (bool) $product->manage_stock,
                    'allow_backorders' => (bool) $product->allow_backorders,
                ])->all(),
            ])
            ->all());
    }

    public function submit(SaveOfferItemRequest $request, Offer $offer): JsonResponse
    {
        $seller = $this->accounts->activeSeller($request->user('seller'));
        $this->guard->assertCampaignParticipation($seller);
        abort_unless(
            $offer->seller_participation
                && $offer->participation_required
                && $offer->status === 'active'
                && $this->sellerCanParticipate($offer, $seller->id),
            404,
        );

        $item = $this->items->save(
            $offer,
            $request->validated(),
            $request->user('seller')->id,
            $seller->id,
        )->load(['product', 'variant']);

        return ApiResponse::success(
            new OfferItemResource($item),
            $item->status === 'pending'
                ? 'Product submitted for approval.'
                : 'Product added to the campaign.',
            201,
        );
    }

    private function usage(int $used, mixed $limit): array
    {
        $limit = is_numeric($limit) ? max(0, (int) $limit) : null;

        return [
            'used' => $used,
            'limit' => $limit,
            'remaining' => $limit === null ? null : max(0, $limit - $used),
        ];
    }

    private function sellerCanParticipate(Offer $offer, int $sellerId): bool
    {
        $deadline = data_get($offer->settings, 'submission_deadline');
        if (filled($deadline) && now()->gt($deadline)) {
            return false;
        }
        $mode = data_get($offer->settings, 'seller_participation_mode', 'admin_only');

        return $mode === 'open'
            || ($mode === 'selected' && $offer->targets()
                ->where('scope', 'seller')
                ->where('target_type', 'seller')
                ->where('target_id', $sellerId)
                ->where('is_exclusion', false)
                ->exists());
    }

    private function offerPayload(Offer $offer): array
    {
        return [
            ...$offer->only([
                'id', 'name', 'slug', 'benefit_type', 'sale_mode', 'status', 'description', 'discount_type',
                'discount_value', 'pricing_mode', 'fixed_offer_price', 'minimum_offer_price',
                'maximum_offer_price', 'minimum_purchase', 'maximum_discount', 'allow_coupons',
                'customer_scope', 'settings', 'eligibility_rules',
            ]),
            'starts_at' => $offer->starts_at?->toISOString(),
            'ends_at' => $offer->ends_at?->toISOString(),
        ];
    }
}
