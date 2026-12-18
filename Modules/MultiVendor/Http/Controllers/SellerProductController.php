<?php

namespace Modules\MultiVendor\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Models\Media;
use App\Services\MediaService;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Modules\Ecommerce\Http\Resources\EcommerceProductListResource;
use Modules\Ecommerce\Http\Resources\EcommerceProductResource;
use Modules\Ecommerce\Models\EcommerceProduct;
use Modules\Ecommerce\Services\EcommerceProductService;
use Modules\MultiVendor\Http\Requests\SaveSellerProductRequest;
use Modules\MultiVendor\Http\Requests\UploadSellerProductMediaRequest;
use Modules\MultiVendor\Services\SellerPortalAccountService;
use Modules\MultiVendor\Services\SellerProductService;

class SellerProductController extends Controller
{
    public function __construct(
        private readonly SellerProductService $products,
        private readonly SellerPortalAccountService $accounts,
    ) {}

    public function index(Request $request): JsonResponse
    {
        $seller = $this->accounts->activeSeller($request->user('seller'));
        $page = $this->products->paginate($seller, $request->validate([
            'search' => ['sometimes', 'nullable', 'string', 'max:100'],
            'status' => ['sometimes', 'nullable', 'string'],
            'per_page' => ['sometimes', 'integer', 'min:1', 'max:50'],
            'cursor' => ['sometimes', 'nullable', 'string'],
        ]));

        return response()->json([
            'success' => true,
            'message' => 'Products loaded.',
            'data' => EcommerceProductListResource::collection($page->items()),
            'meta' => ['next_cursor' => $page->nextCursor()?->encode(), 'per_page' => $page->perPage()],
        ]);
    }

    public function categories(Request $request): JsonResponse
    {
        $this->accounts->activeSeller($request->user('seller'));
        $data = $request->validate(['search' => ['sometimes', 'string', 'max:100']]);

        return ApiResponse::success($this->products->categories(trim($data['search'] ?? '')));
    }

    public function media(Request $request): JsonResponse
    {
        $this->accounts->activeSeller($request->user('seller'));
        $filters = $request->validate([
            'search' => ['sometimes', 'nullable', 'string', 'max:100'],
            'cursor' => ['sometimes', 'nullable', 'string'],
            'file_type' => ['sometimes', 'string', 'in:image,video'],
        ]);
        $sellerUserId = $request->user('seller')->id;
        $search = trim($filters['search'] ?? '');
        $fileType = $filters['file_type'] ?? 'image';
        $page = Media::query()
            ->select(['id', 'storage_profile_id', 'disk', 'path', 'thumbnail_path', 'original_name', 'visibility', 'mime_type', 'size', 'width', 'height'])
            ->where('owner_user_id', $sellerUserId)
            ->where('uploaded_by', $sellerUserId)
            ->where('visibility', 'public')
            ->where('mime_type', 'like', $fileType.'/%')
            ->when($search !== '', fn ($query) => $query->where('original_name', 'like', '%'.$search.'%'))
            ->orderByDesc('id')
            ->cursorPaginate(24);

        return response()->json([
            'success' => true,
            'data' => collect($page->items())->map(fn (Media $item) => [
                'id' => $item->id,
                'name' => $item->original_name,
                'original_name' => $item->original_name,
                'mime_type' => $item->mime_type,
                'size' => $item->size,
                'width' => $item->width,
                'height' => $item->height,
                'url' => $item->url,
                'thumb_url' => $item->thumb_url,
            ])->all(),
            'meta' => ['next_cursor' => $page->nextCursor()?->encode()],
        ]);
    }

    public function show(Request $request, EcommerceProduct $product, EcommerceProductService $ecommerceProducts): JsonResponse
    {
        $seller = $this->accounts->activeSeller($request->user('seller'));
        $this->products->owned($seller, $product);

        return ApiResponse::success(new EcommerceProductResource($ecommerceProducts->freshProduct($product)));
    }

    public function store(SaveSellerProductRequest $request): JsonResponse
    {
        $seller = $this->accounts->activeSeller($request->user('seller'));
        $product = $this->products->create($seller, $request->validated());

        return ApiResponse::success(new EcommerceProductResource($product), 'Product saved as draft for admin review.', 201);
    }

    public function update(SaveSellerProductRequest $request, EcommerceProduct $product): JsonResponse
    {
        $seller = $this->accounts->activeSeller($request->user('seller'));
        $product = $this->products->update($seller, $product, $request->validated());

        return ApiResponse::success(new EcommerceProductResource($product), 'Product changes saved as draft for admin review.');
    }

    public function uploadMedia(UploadSellerProductMediaRequest $request, MediaService $media): JsonResponse
    {
        $this->accounts->activeSeller($request->user('seller'));
        $item = $media->upload($request->file('file'), [
            'uploaded_by' => $request->user('seller')->id,
            'owner_user_id' => $request->user('seller')->id,
            'visibility' => 'public',
            'generate_thumbnail' => $request->input('file_type') === 'image',
        ]);

        return ApiResponse::success([
            'id' => $item->id,
            'name' => $item->original_name,
            'original_name' => $item->original_name,
            'mime_type' => $item->mime_type,
            'size' => $item->size,
            'width' => $item->width,
            'height' => $item->height,
            'url' => $item->url,
            'thumb_url' => $item->thumb_url,
        ], 'File uploaded.', 201);
    }
}
