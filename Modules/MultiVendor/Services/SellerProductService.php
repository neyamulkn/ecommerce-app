<?php

namespace Modules\MultiVendor\Services;

use App\Models\Category;
use App\Services\Addons\AddonDiscoveryService;
use Illuminate\Contracts\Pagination\CursorPaginator;
use Modules\Ecommerce\Models\EcommerceProduct;
use Modules\Ecommerce\Services\EcommerceProductService;
use Modules\MultiVendor\Models\Seller;

class SellerProductService
{
    public function __construct(private readonly EcommerceProductService $products) {}

    public function paginate(Seller $seller, array $filters): CursorPaginator
    {
        $search = trim((string) ($filters['search'] ?? ''));
        $perPage = min(max((int) ($filters['per_page'] ?? 20), 1), 50);

        $page = EcommerceProduct::query()
            ->select(['id', 'seller_id', 'title', 'slug', 'product_type', 'product_structure', 'sku', 'regular_price', 'sale_price', 'stock', 'low_stock_threshold', 'status', 'visibility', 'thumbnail_media_id'])
            ->where('seller_id', $seller->id)
            ->with(['categories:id,name', 'thumbnailMedia:id,storage_profile_id,disk,path,thumbnail_path'])
            ->withCount('variants')
            ->when($search !== '', fn ($query) => $query->where(fn ($query) => $query
                ->where('title', 'like', "%{$search}%")
                ->orWhere('sku', 'like', "%{$search}%")))
            ->when(in_array($filters['status'] ?? null, ['draft', 'published', 'scheduled', 'archived'], true),
                fn ($query) => $query->where('status', $filters['status']))
            ->orderByDesc('id')
            ->cursorPaginate($perPage);

        app(\Modules\Ecommerce\Services\EcommerceBundleService::class)->prepareMany($page->getCollection());

        return $page;
    }

    public function categories(string $search): array
    {
        return Category::query()
            ->where('module_key', 'ecommerce')
            ->where('status', true)
            ->when($search !== '', fn ($query) => $query->where('name', 'like', '%'.$search.'%'))
            ->orderBy('name')
            ->limit(30)
            ->get(['id', 'name'])
            ->all();
    }

    public function owned(Seller $seller, EcommerceProduct $product): EcommerceProduct
    {
        abort_unless((int) $product->seller_id === (int) $seller->id, 404);

        return $product;
    }

    public function create(Seller $seller, array $data): EcommerceProduct
    {
        return $this->products->create([
            ...$data,
            'seller_id' => $seller->id,
            'status' => 'draft',
            'visibility' => 'public',
            'is_featured' => false,
            'collection_ids' => [],
            'extensions' => $this->enabledExtensions($data['extensions'] ?? []),
        ]);
    }

    public function update(Seller $seller, EcommerceProduct $product, array $data): EcommerceProduct
    {
        $this->owned($seller, $product);

        return $this->products->update($product, [
            ...$data,
            'seller_id' => $seller->id,
            'status' => 'draft',
            'visibility' => $product->visibility,
            'is_featured' => $product->is_featured,
            'collection_ids' => $product->collections()->pluck('ecommerce_collections.id')->all(),
            'extensions' => [
                ...($product->extensions ?? []),
                ...$this->enabledExtensions($data['extensions'] ?? []),
            ],
        ]);
    }

    private function enabledExtensions(array $extensions): array
    {
        $addons = app(AddonDiscoveryService::class);
        $sellerEnabled = collect($addons->enabledAddonKeys())
            ->filter(function (string $slug) use ($addons): bool {
                try {
                    return (bool) data_get($addons->manifest($slug), 'metadata.product_form.seller', false);
                } catch (\RuntimeException) {
                    return false;
                }
            })
            ->all();

        return array_intersect_key(
            $extensions,
            array_flip($sellerEnabled),
        );
    }
}
