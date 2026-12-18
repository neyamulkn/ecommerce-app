<?php

namespace Modules\MultiVendor\Services;

use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Modules\Ecommerce\Models\EcommerceProduct;
use Modules\MultiVendor\Models\Seller;

class SellerProfileService
{
    public function products(Seller $seller, array $filters): LengthAwarePaginator
    {
        $search = trim((string) ($filters['search'] ?? ''));

        return EcommerceProduct::query()
            ->select([
                'id', 'seller_id', 'title', 'slug', 'product_type', 'regular_price', 'sale_price',
                'sku', 'stock', 'low_stock_threshold', 'thumbnail_media_id', 'status', 'visibility',
            ])
            ->where('seller_id', $seller->id)
            ->with([
                'categories:id,name',
                'thumbnailMedia:id,storage_profile_id,disk,path,thumbnail_path',
            ])
            ->withCount('variants')
            ->withSum('variants as variant_stock', 'stock')
            ->when($search !== '', fn ($query) => $query->where(fn ($query) => $query
                ->where('title', 'like', '%'.$search.'%')
                ->orWhere('sku', 'like', $search.'%')))
            ->when(filled($filters['status'] ?? null), fn ($query) => $query->where('status', $filters['status']))
            ->latest('id')
            ->paginate(min(50, max(1, (int) ($filters['per_page'] ?? 15))));
    }
}
