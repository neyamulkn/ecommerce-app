<?php

namespace Modules\BusinessShowcase\Services;

use App\Models\Category;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Modules\BusinessShowcase\Models\BusinessShowcaseBrand;
use Modules\BusinessShowcase\Models\BusinessShowcaseProduct;

class BusinessShowcaseProductService
{
    public function paginate(array $filters): LengthAwarePaginator
    {
        return BusinessShowcaseProduct::query()
            ->with(['category:id,name,slug,module_key', 'brand:id,name,slug'])
            ->when($filters['search'] ?? null, function ($query, string $search): void {
                $query->where(fn ($query) => $query
                    ->where('name', 'like', "%{$search}%")
                    ->orWhere('slug', 'like', "%{$search}%")
                    ->orWhere('sku', 'like', "%{$search}%")
                    ->orWhere('model', 'like', "%{$search}%"));
            })
            ->when($filters['status'] ?? null, fn ($query, string $status) => $query->where('status', $status))
            ->when($filters['category_id'] ?? null, fn ($query, $categoryId) => $query->where('category_id', $categoryId))
            ->when($filters['brand_id'] ?? null, fn ($query, $brandId) => $query->where('brand_id', $brandId))
            ->when(isset($filters['is_featured']), fn ($query) => $query->where('is_featured', (bool) $filters['is_featured']))
            ->latest('id')
            ->paginate(min(max((int) ($filters['per_page'] ?? 15), 1), 100));
    }

    public function create(array $data): BusinessShowcaseProduct
    {
        return DB::transaction(function () use ($data): BusinessShowcaseProduct {
            $data['slug'] = $this->uniqueSlug($data['slug'] ?? $data['name']);
            $data['published_at'] = $this->publishedAt($data);
            $product = BusinessShowcaseProduct::create($this->productPayload($data));
            $this->syncRelations($product, $data);

            return $product->fresh($this->relations());
        });
    }

    public function update(BusinessShowcaseProduct $product, array $data): BusinessShowcaseProduct
    {
        return DB::transaction(function () use ($product, $data): BusinessShowcaseProduct {
            $data['slug'] = $this->uniqueSlug($data['slug'] ?? $data['name'], $product->id);
            $data['published_at'] = $this->publishedAt($data, $product);
            $product->update($this->productPayload($data));
            $this->syncRelations($product, $data);

            return $product->fresh($this->relations());
        });
    }

    public function delete(BusinessShowcaseProduct $product): void
    {
        DB::transaction(function () use ($product): void {
            $product->gallery()->detach();
            $product->relatedProducts()->detach();
            $product->delete();
        });
    }

    public function updateStatus(BusinessShowcaseProduct $product, string $status): BusinessShowcaseProduct
    {
        $product->update([
            'status' => $status,
            'published_at' => $status === 'published' ? ($product->published_at ?? now()) : $product->published_at,
        ]);

        return $product->fresh($this->relations());
    }

    public function formOptions(?int $excludeProductId = null): array
    {
        return [
            'categories' => Category::query()
                ->where('module_key', 'business-showcase')
                ->where('status', true)
                ->orderBy('sort_order')
                ->orderBy('name')
                ->get(['id', 'parent_id', 'name', 'slug', 'description', 'image', 'thumb_image']),
            'brands' => BusinessShowcaseBrand::query()
                ->where('status', true)
                ->orderBy('sort_order')
                ->orderBy('name')
                ->get(['id', 'name', 'slug']),
            'statuses' => ['draft', 'published', 'archived'],
        ];
    }

    public function relations(): array
    {
        return [
            'category:id,name,slug,module_key',
            'brand:id,name,slug,logo,status',
            'gallery',
            'specifications',
            'relatedProducts:id,name,slug,thumbnail',
        ];
    }

    private function productPayload(array $data): array
    {
        return Arr::only($data, [
            'category_id', 'brand_id', 'name', 'slug', 'sku', 'model', 'short_description',
            'description', 'price', 'show_price', 'thumbnail', 'video_type', 'video_url', 'status', 'is_featured',
            'meta_title', 'meta_description', 'published_at',
        ]);
    }

    private function syncRelations(BusinessShowcaseProduct $product, array $data): void
    {
        if (array_key_exists('gallery_media_ids', $data)) {
            $product->gallery()->detach();
            foreach (array_values(array_unique($data['gallery_media_ids'])) as $index => $mediaId) {
                $product->gallery()->attach($mediaId, ['collection' => 'gallery', 'sort_order' => $index + 1]);
            }
        }

        if (array_key_exists('specifications', $data)) {
            $product->specifications()->delete();
            foreach ($data['specifications'] as $index => $specification) {
                $product->specifications()->create([
                    'group_name' => $specification['group_name'] ?? null,
                    'label' => $specification['label'],
                    'value' => $specification['value'],
                    'sort_order' => $specification['sort_order'] ?? ($index + 1),
                ]);
            }
        }

        if (array_key_exists('related_product_ids', $data)) {
            $sync = [];
            foreach (array_values(array_unique($data['related_product_ids'])) as $index => $relatedId) {
                $sync[$relatedId] = ['sort_order' => $index + 1];
            }
            $product->relatedProducts()->sync($sync);
        }
    }

    private function publishedAt(array $data, ?BusinessShowcaseProduct $product = null): mixed
    {
        if (($data['status'] ?? $product?->status) !== 'published') {
            return $product?->published_at;
        }

        return $product?->published_at ?? now();
    }

    private function uniqueSlug(string $value, ?int $ignoreId = null): string
    {
        $base = Str::slug($value) ?: 'product';
        $slug = $base;
        $suffix = 2;

        while (BusinessShowcaseProduct::withTrashed()
            ->where('slug', $slug)
            ->when($ignoreId, fn ($query) => $query->where('id', '!=', $ignoreId))
            ->exists()) {
            $slug = "{$base}-{$suffix}";
            $suffix++;
        }

        return $slug;
    }
}
