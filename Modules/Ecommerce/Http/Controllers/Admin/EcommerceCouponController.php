<?php

namespace Modules\Ecommerce\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Modules\Ecommerce\Http\Requests\EcommerceCouponUsageIndexRequest;
use Modules\Ecommerce\Http\Requests\SaveEcommerceCouponRequest;
use Modules\Ecommerce\Http\Requests\UpdateEcommerceCouponStatusRequest;
use Modules\Ecommerce\Http\Resources\EcommerceCouponResource;
use Modules\Ecommerce\Models\EcommerceCoupon;
use Modules\Ecommerce\Services\EcommerceCouponService;

class EcommerceCouponController extends Controller
{
    public function __construct(private readonly EcommerceCouponService $coupons) {}

    public function index(Request $request): JsonResponse
    {
        $data = $request->validate(['search' => ['nullable', 'string', 'max:100'], 'status' => ['nullable', 'in:active,inactive'], 'page' => ['nullable', 'integer', 'min:1'], 'per_page' => ['nullable', 'integer', 'min:1', 'max:100']]);
        $query = EcommerceCoupon::query()->addSelect(['used_count' => DB::table('ecommerce_coupon_usages')
            ->selectRaw('count(*)')->whereColumn('coupon_id', 'ecommerce_coupons.id')->whereNull('released_at')]);
        $query->when(filled($data['search'] ?? null), function ($query) use ($data): void {
            $search = trim((string) $data['search']);
            $query->where(fn ($query) => $query
                ->where('code', 'like', $search.'%')
                ->orWhere('name', 'like', $search.'%'));
        });
        $query->when(filled($data['status'] ?? null), fn ($query) => $query->where('is_active', $data['status'] === 'active'));
        $items = $query->latest('id')->paginate(min(100, max(1, (int) ($data['per_page'] ?? 15))));

        return ApiResponse::paginated($items, EcommerceCouponResource::collection($items));
    }

    public function show(EcommerceCoupon $coupon): JsonResponse
    {
        return ApiResponse::success(new EcommerceCouponResource($coupon->load('targets')));
    }

    public function options(Request $request): JsonResponse
    {
        $data = $request->validate(['type' => ['required', 'in:products,categories,collections,customers,audiences'], 'search' => ['nullable', 'string', 'max:100'], 'selected_id' => ['nullable', 'integer', 'min:1'], 'selected_ids' => ['sometimes', 'array', 'max:5000'], 'selected_ids.*' => ['integer', 'min:1']]);

        return ApiResponse::success($this->coupons->targetOptions($data['type'], $data['search'] ?? '', $data['selected_id'] ?? null, $data['selected_ids'] ?? []));
    }

    public function store(SaveEcommerceCouponRequest $request): JsonResponse
    {
        return ApiResponse::success(new EcommerceCouponResource($this->coupons->save(new EcommerceCoupon, $request->validated())), 'Coupon created.', 201);
    }

    public function targets(Request $request): JsonResponse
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
            'cursor' => ['nullable', 'string', 'max:1000'],
        ]);
        $items = $this->coupons->targetPage($data);

        return ApiResponse::paginated($items, $items->items());
    }

    public function usages(EcommerceCouponUsageIndexRequest $request, EcommerceCoupon $coupon): JsonResponse
    {
        $data = $request->validated();
        $items = $this->coupons->usagePage(
            $coupon,
            $data,
            (int) ($data['per_page'] ?? 15),
        );

        return ApiResponse::success([
            'items' => $items->items(),
            'meta' => ApiResponse::paginationMeta($items),
            'summary' => $this->coupons->usageSummary($coupon),
        ]);
    }

    public function update(SaveEcommerceCouponRequest $request, EcommerceCoupon $coupon): JsonResponse
    {
        return ApiResponse::success(new EcommerceCouponResource($this->coupons->save($coupon, $request->validated())), 'Coupon updated.');
    }

    public function updateStatus(UpdateEcommerceCouponStatusRequest $request, EcommerceCoupon $coupon): JsonResponse
    {
        $updatedCoupon = $this->coupons->updateStatus(
            $coupon,
            (bool) $request->validated('is_active'),
        );

        return ApiResponse::success(
            new EcommerceCouponResource($updatedCoupon),
            $updatedCoupon->is_active ? 'Coupon activated.' : 'Coupon deactivated.',
        );
    }

    public function destroy(EcommerceCoupon $coupon): JsonResponse
    {
        $coupon->delete();

        return ApiResponse::success(null, 'Coupon removed. Existing orders are unchanged.');
    }
}
