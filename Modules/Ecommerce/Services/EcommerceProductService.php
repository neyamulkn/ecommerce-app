<?php

namespace Modules\Ecommerce\Services;

use App\Models\Category;
use App\Support\ModuleStatus;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Event;
use Modules\Ecommerce\Models\EcommerceProduct;
use Modules\Ecommerce\Models\EcommerceProductVariant;

class EcommerceProductService
{
    public function paginate(array $filters): LengthAwarePaginator
    {
        $page = EcommerceProduct::query()
            ->select([
                'id', 'title', 'slug', 'product_type', 'product_structure', 'regular_price', 'sale_price',
                'sku', 'stock', 'low_stock_threshold', 'thumbnail_media_id', 'status',
                'visibility',
            ])
            ->when(ModuleStatus::enabled('multi-vendor'), fn ($query) => $query->addSelect('seller_id'))
            ->with([
                'categories:id,name',
                'thumbnailMedia:id,storage_profile_id,disk,path,thumbnail_path',
            ])
            ->withCount('variants')
            ->withSum('variants as variant_stock', 'stock')
            ->when($filters['search'] ?? null, function ($query, string $search): void {
                $query->where(function ($query) use ($search): void {
                    $query->where('title', 'like', "%{$search}%")
                        ->orWhere('sku', 'like', "%{$search}%")
                        ->orWhere('slug', 'like', "%{$search}%");
                });
            })
            ->when($filters['status'] ?? null, fn ($query, string $status) => $query->where('status', $status))
            ->when($filters['product_type'] ?? null, fn ($query, string $type) => $query->where('product_type', $type))
            ->when($filters['brand'] ?? null, fn ($query, string $brand) => $query->where('brand', $brand))
            ->when($filters['category_id'] ?? null, fn ($query, int|string $categoryId) => $query->whereHas('categories', fn ($query) => $query->whereKey($categoryId)))
            ->when(($filters['stock_status'] ?? null) === 'low', fn ($query) => $query->whereColumn('stock', '<=', 'low_stock_threshold'))
            ->when(($filters['stock_status'] ?? null) === 'out', fn ($query) => $query->where('stock', 0))
            ->when(($filters['stock_status'] ?? null) === 'in', fn ($query) => $query->where('stock', '>', 0))
            ->when(
                ($filters['sort_by'] ?? 'latest') === 'name',
                fn ($query) => $query->orderBy('title'),
                fn ($query) => $query->latest('id'),
            )
            ->paginate(min(max((int) ($filters['per_page'] ?? 15), 1), 100));

        app(EcommerceBundleService::class)->prepareMany($page->getCollection());

        return $page;
    }

    public function summary(): array
    {
        $counts = EcommerceProduct::query()
            ->selectRaw('COUNT(*) as total')
            ->selectRaw("SUM(CASE WHEN status = 'published' THEN 1 ELSE 0 END) as published")
            ->selectRaw("SUM(CASE WHEN status = 'draft' THEN 1 ELSE 0 END) as draft")
            ->selectRaw('SUM(CASE WHEN manage_stock = 1 AND stock <= low_stock_threshold THEN 1 ELSE 0 END) as low_stock')
            ->first();

        return [
            'total' => (int) ($counts?->total ?? 0),
            'published' => (int) ($counts?->published ?? 0),
            'draft' => (int) ($counts?->draft ?? 0),
            'low_stock' => (int) ($counts?->low_stock ?? 0),
            'filter_options' => [
                'brands' => EcommerceProduct::query()->whereNotNull('brand')->distinct()->orderBy('brand')->pluck('brand')->values(),
                'categories' => Category::query()
                    ->where('module_key', 'ecommerce')
                    ->where('status', true)
                    ->orderBy('name')
                    ->get(['id', 'name']),
            ],
        ];
    }

    public function create(array $data): EcommerceProduct
    {
        return DB::transaction(function () use ($data): EcommerceProduct {
            $this->assertPublishingAllowed($data);
            $product = EcommerceProduct::create($this->productData($data));
            $this->syncRelatedData($product, $data);

            return $this->freshProduct($product);
        });
    }

    public function update(EcommerceProduct $product, array $data): EcommerceProduct
    {
        return DB::transaction(function () use ($product, $data): EcommerceProduct {
            if ($product->product_structure === 'bundle') {
                throw \Illuminate\Validation\ValidationException::withMessages(['product' => 'Edit bundle products from Products → Bundles.']);
            }
            $targetSellerId = (int) ($data['seller_id'] ?? 0);
            if (ModuleStatus::enabled('multi-vendor')
                && ($data['status'] ?? null) === 'published'
                && $targetSellerId > 0
                && ($product->status !== 'published' || (int) $product->seller_id !== $targetSellerId)) {
                $this->assertPublishingAllowed($data);
            }
            $product->update($this->productData($data));
            $this->syncRelatedData($product, $data);

            return $this->freshProduct($product);
        });
    }

    public function delete(EcommerceProduct $product): void
    {
        $product->delete();
    }

    public function updateStatus(array $ids, string $status): int
    {
        return DB::transaction(function () use ($ids, $status): int {
            if ($status === 'published' && ModuleStatus::enabled('multi-vendor')) {
                EcommerceProduct::query()
                    ->whereKey($ids)
                    ->whereNotNull('seller_id')
                    ->where('status', '!=', 'published')
                    ->selectRaw('seller_id, COUNT(*) as products_count')
                    ->groupBy('seller_id')
                    ->get()
                    ->each(fn (EcommerceProduct $product) => $this->dispatchPublishingGuard(
                        (int) $product->seller_id,
                        (int) $product->products_count,
                    ));
            }

            return EcommerceProduct::query()->whereKey($ids)->update(['status' => $status]);
        });
    }

    public function deleteMany(array $ids): int
    {
        return EcommerceProduct::query()->whereKey($ids)->delete();
    }

    public function freshProduct(EcommerceProduct $product): EcommerceProduct
    {
        return $product->fresh([
            'categories:id,name,slug,parent_id',
            'collections:id,name,slug',
            'thumbnailMedia:id,storage_profile_id,disk,path,thumbnail_path',
            'gallery:id,storage_profile_id,disk,path,thumbnail_path,alt_text',
            'variants.imageMedia:id,storage_profile_id,disk,path,thumbnail_path',
        ]);
    }

    private function productData(array $data): array
    {
        $excluded = ['categories', 'collection_ids', 'gallery_media_ids', 'variants'];
        if (! ModuleStatus::enabled('multi-vendor')) {
            $excluded[] = 'seller_id';
        }

        return [...Arr::except($data, $excluded), 'product_structure' => empty($data['variation_attributes']) ? 'simple' : 'variable'];
    }

    private function assertPublishingAllowed(array $data): void
    {
        if (! ModuleStatus::enabled('multi-vendor')
            || ($data['status'] ?? null) !== 'published'
            || empty($data['seller_id'])) {
            return;
        }

        $this->dispatchPublishingGuard((int) $data['seller_id']);
    }

    private function dispatchPublishingGuard(int $sellerId, int $additional = 1): void
    {
        Event::dispatch('ecommerce.product.publishing', [[
            'seller_id' => $sellerId,
            'additional' => $additional,
        ]]);
    }

    private function syncRelatedData(EcommerceProduct $product, array $data): void
    {
        $primaryCategoryId = (int) data_get($data, 'categories.primary.id');
        $product->categories()->sync([
            $primaryCategoryId => ['is_primary' => true],
        ]);
        $product->collections()->sync(collect($data['collection_ids'] ?? [])
            ->values()
            ->mapWithKeys(fn (int|string $id, int $index): array => [(int) $id => ['sort_order' => $index]])
            ->all());

        $product->gallery()->sync(collect($data['gallery_media_ids'] ?? [])
            ->values()
            ->mapWithKeys(fn (int|string $id, int $index): array => [(int) $id => [
                'collection' => 'gallery',
                'sort_order' => $index,
            ]])
            ->all());

        $this->syncVariants($product, $data['variants'] ?? []);
    }

    private function syncVariants(EcommerceProduct $product, array $variants): void
    {
        $existing = $product->variants()->lockForUpdate()->get();
        $existingById = $existing->keyBy('id');
        $existingByCombination = $existing->keyBy(
            fn (EcommerceProductVariant $variant): string => $this->variantCombinationKey(
                $variant->combination ?? [],
            ),
        );
        $existingBySku = $existing
            ->filter(fn (EcommerceProductVariant $variant): bool => filled($variant->sku))
            ->keyBy(fn (EcommerceProductVariant $variant): string => mb_strtolower(trim($variant->sku)));
        $retainedIds = [];

        foreach ($variants as $index => $variantData) {
            $variantId = (int) ($variantData['id'] ?? 0);
            $combinationKey = $this->variantCombinationKey($variantData['combination'] ?? []);
            $skuKey = filled($variantData['sku'] ?? null)
                ? mb_strtolower(trim((string) $variantData['sku']))
                : null;
            $variant = ($variantId ? $existingById->get($variantId) : null)
                ?? $existingByCombination->get($combinationKey)
                ?? ($skuKey ? $existingBySku->get($skuKey) : null);
            $payload = [
                ...Arr::except($variantData, ['id']),
                'sort_order' => $index,
            ];

            if ($variant && ! in_array($variant->id, $retainedIds, true)) {
                $variant->update($payload);
                $retainedIds[] = $variant->id;

                continue;
            }

            $retainedIds[] = $product->variants()->create($payload)->id;
        }

        $existing
            ->whereNotIn('id', $retainedIds)
            ->filter(fn (EcommerceProductVariant $variant): bool => $variant->is_active)
            ->each(fn (EcommerceProductVariant $variant) => $variant->update(['is_active' => false]));
    }

    private function variantCombinationKey(array $combination): string
    {
        return collect($combination)
            ->map(function (mixed $option, mixed $key): array {
                if (! is_array($option)) {
                    return [
                        'attribute' => mb_strtolower(trim((string) $key)),
                        'value' => mb_strtolower(trim((string) $option)),
                    ];
                }

                $value = $option['value'] ?? null;

                return [
                    'attribute' => mb_strtolower(trim((string) ($option['attributeId']
                        ?? $option['attribute_id']
                        ?? $option['attribute']
                        ?? $key))),
                    'value' => mb_strtolower(trim((string) (is_array($value)
                        ? ($value['id'] ?? $value['name'] ?? $value['value'] ?? '')
                        : ($value ?? $option['name'] ?? $option['label'] ?? '')))),
                ];
            })
            ->sortBy('attribute')
            ->values()
            ->toJson();
    }
}
