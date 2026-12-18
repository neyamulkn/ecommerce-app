<?php

namespace Modules\OffersPromotions\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Modules\Ecommerce\Models\EcommerceProduct;
use Modules\OffersPromotions\Http\Requests\SaveOfferItemRequest;
use Modules\OffersPromotions\Http\Requests\SaveOfferItemsRequest;
use Modules\OffersPromotions\Http\Resources\OfferItemResource;
use Modules\OffersPromotions\Models\Offer;
use Modules\OffersPromotions\Models\OfferItem;
use Modules\OffersPromotions\Services\OfferItemService;

class OfferItemController extends Controller
{
    public function __construct(private readonly OfferItemService $items) {}

    public function productOptions(Request $request, Offer $offer): JsonResponse
    {
        $data = $request->validate([
            'product_id' => ['required', 'integer', Rule::exists('ecommerce_products', 'id')->whereNull('deleted_at')],
        ]);
        $product = EcommerceProduct::query()
            ->select(['id', 'title', 'sku', 'regular_price', 'sale_price', 'status'])
            ->with(['variants' => fn ($query) => $query
                ->select(['id', 'product_id', 'sku', 'regular_price', 'sale_price', 'is_active'])
                ->where('is_active', true)])
            ->findOrFail($data['product_id']);

        return ApiResponse::success([
            'id' => $product->id,
            'title' => $product->title,
            'sku' => $product->sku,
            'regular_price' => $product->regular_price,
            'sale_price' => $product->sale_price,
            'status' => $product->status,
            'variants' => $product->variants->map(fn ($variant): array => [
                'id' => $variant->id,
                'sku' => $variant->sku,
                'regular_price' => $variant->regular_price,
                'sale_price' => $variant->sale_price,
            ])->all(),
        ]);
    }

    public function productOptionsMany(Request $request, Offer $offer): JsonResponse
    {
        $data = $request->validate([
            'product_ids' => ['required', 'array', 'min:1', 'max:30'],
            'product_ids.*' => ['required', 'integer', 'distinct', 'min:1'],
        ]);

        return ApiResponse::success($this->items->productOptions($offer, $data['product_ids']));
    }

    public function index(Request $request, Offer $offer): JsonResponse
    {
        $data = $request->validate([
            'per_page' => ['nullable', 'integer', 'min:1', 'max:100'],
            'search' => ['nullable', 'string', 'max:100'],
            'status' => ['nullable', 'in:pending,approved,paused,rejected'],
            'seller_id' => ['nullable', 'integer', 'min:1'],
            'cursor' => ['nullable', 'string', 'max:1000'],
        ]);
        $items = $this->items->paginate($offer, $data);

        return ApiResponse::paginated($items, OfferItemResource::collection($items));
    }

    public function store(SaveOfferItemRequest $request, Offer $offer): JsonResponse
    {
        return ApiResponse::success(
            new OfferItemResource($this->items->save($offer, $request->validated(), $request->user()?->id)->load(['product', 'variant'])),
            'Offer product saved.',
            201,
        );
    }

    public function storeMany(SaveOfferItemsRequest $request, Offer $offer): JsonResponse
    {
        return ApiResponse::success(
            ['count' => $this->items->saveMany($offer, $request->validated('items'), $request->user()?->id)],
            'Offer products saved.',
            201,
        );
    }

    public function bulkStatus(Request $request, Offer $offer): JsonResponse
    {
        $data = $request->validate([
            'item_ids' => ['required', 'array', 'min:1', 'max:100'],
            'item_ids.*' => ['required', 'integer', 'distinct', 'min:1'],
            'action' => ['required', Rule::in(['approve', 'pause', 'resume', 'reject'])],
            'rejection_reason' => ['nullable', 'required_if:action,reject', 'string', 'max:1000'],
        ]);
        $result = $this->items->updateManyStatus(
            $offer,
            $data['item_ids'],
            $data['action'],
            $request->user()?->id,
            $data['rejection_reason'] ?? null,
        );
        $actionLabel = match ($data['action']) {
            'approve' => 'approved',
            'pause' => 'paused',
            'resume' => 'resumed',
            'reject' => 'rejected',
        };
        $message = "{$result['updated']} offer products {$actionLabel}.";
        if ($result['skipped'] > 0) {
            $message .= " {$result['skipped']} skipped because their current status is not eligible.";
        }

        return ApiResponse::success(
            $result,
            $message,
        );
    }

    public function bulkRemove(Request $request, Offer $offer): JsonResponse
    {
        $data = $request->validate([
            'item_ids' => ['required', 'array', 'min:1', 'max:100'],
            'item_ids.*' => ['required', 'integer', 'distinct', 'min:1'],
        ]);
        $count = $this->items->removeMany($offer, $data['item_ids']);

        return ApiResponse::success(
            ['count' => $count],
            "{$count} offer products removed.",
        );
    }

    public function destroy(Offer $offer, OfferItem $item): JsonResponse
    {
        $this->items->remove($offer, $item);

        return ApiResponse::success(null, 'Offer product removed.');
    }

    public function review(Request $request, Offer $offer, OfferItem $item): JsonResponse
    {
        $data = $request->validate([
            'status' => ['required', Rule::in(['approved', 'paused', 'rejected'])],
            'rejection_reason' => ['nullable', 'required_if:status,rejected', 'string', 'max:1000'],
        ]);

        return ApiResponse::success(
            new OfferItemResource($this->items->review(
                $offer,
                $item,
                $data['status'],
                $request->user()?->id,
                $data['rejection_reason'] ?? null,
            )->load(['product', 'variant'])),
            match ($data['status']) {
                'approved' => 'Offer product activated.',
                'paused' => 'Offer product paused.',
                default => 'Seller product rejected.',
            },
        );
    }
}
