<?php

namespace Modules\Ecommerce\Services;

use App\Models\Category;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Pagination\Cursor;
use Illuminate\Pagination\CursorPaginator;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;
use Modules\Ecommerce\Models\EcommerceCollection;
use Modules\Ecommerce\Models\EcommerceProduct;

class EcommerceCollectionService
{
    public function paginate(array $filters): LengthAwarePaginator
    {
        return EcommerceCollection::query()
            ->select([
                'id', 'name', 'slug', 'description', 'image', 'mode', 'visibility',
                'status', 'rules', 'sort_order', 'created_at', 'updated_at',
            ])
            ->withCount('products')
            ->when(filled($filters['search'] ?? null), function (Builder $query) use ($filters): void {
                $search = trim((string) $filters['search']);
                $query->where(fn (Builder $query) => $query
                    ->where('name', 'like', "%{$search}%")
                    ->orWhere('slug', 'like', "%{$search}%"));
            })
            ->when(filled($filters['mode'] ?? null), fn (Builder $query) => $query->where('mode', $filters['mode']))
            ->when(filled($filters['status'] ?? null), fn (Builder $query) => $query->where('status', $filters['status']))
            ->when(filled($filters['visibility'] ?? null), fn (Builder $query) => $query->where('visibility', $filters['visibility']))
            ->orderBy('sort_order')
            ->latest('id')
            ->paginate(min(max((int) ($filters['per_page'] ?? 15), 1), 100));
    }

    public function save(EcommerceCollection $collection, array $data): EcommerceCollection
    {
        return DB::transaction(function () use ($collection, $data): EcommerceCollection {
            $collection->fill(Arr::except($data, ['product_ids']));
            if (! $collection->exists) {
                $collection->created_by = auth()->id();
            }
            $collection->save();

            if ($collection->mode === 'manual') {
                $collection->products()->sync(collect($data['product_ids'] ?? [])
                    ->values()
                    ->mapWithKeys(fn (int|string $id, int $index): array => [(int) $id => ['sort_order' => $index]])
                    ->all());
            } else {
                $collection->products()->detach();
            }

            return $collection->fresh('products:id');
        });
    }

    public function delete(EcommerceCollection $collection): void
    {
        if (DB::table('ecommerce_coupon_targets')
            ->where('target_type', 'collection')
            ->where('target_id', $collection->id)
            ->exists()) {
            throw ValidationException::withMessages([
                'collection' => 'This collection is used by an ecommerce coupon.',
            ]);
        }

        $collection->delete();
    }

    public function products(EcommerceCollection $collection, array $filters): LengthAwarePaginator
    {
        $query = $this->matchingProductsQuery($collection)
            ->select([
                'ecommerce_products.id', 'ecommerce_products.title', 'ecommerce_products.slug',
                'ecommerce_products.sku', 'ecommerce_products.regular_price',
                'ecommerce_products.sale_price', 'ecommerce_products.stock',
                'ecommerce_products.status', 'ecommerce_products.thumbnail_media_id',
            ])
            ->with('thumbnailMedia:id,storage_profile_id,disk,path,thumbnail_path')
            ->when(filled($filters['search'] ?? null), function (Builder $query) use ($filters): void {
                $search = trim((string) $filters['search']);
                $query->where(fn (Builder $query) => $query
                    ->where('ecommerce_products.title', 'like', "%{$search}%")
                    ->orWhere('ecommerce_products.sku', 'like', "%{$search}%"));
            });

        if ($collection->mode === 'manual') {
            $query->orderBy('ecommerce_collection_product.sort_order');
        } else {
            $query->latest('ecommerce_products.id');
        }

        return $query->paginate(min(max((int) ($filters['per_page'] ?? 15), 1), 100));
    }

    public function productCandidates(array $filters): CursorPaginator
    {
        $selectedIds = collect($filters['selected_ids'] ?? [])->map(fn ($id): int => (int) $id)->all();

        return EcommerceProduct::query()
            ->select([
                'id', 'title', 'sku', 'status', 'thumbnail_media_id', 'regular_price', 'sale_price',
            ])
            ->with([
                'categories:id,name',
                'thumbnailMedia:id,storage_profile_id,disk,path,thumbnail_path',
            ])
            ->when(filled($filters['search'] ?? null), function (Builder $query) use ($filters): void {
                $search = trim((string) $filters['search']);
                $query->where(fn (Builder $query) => $query
                    ->where('title', 'like', $search.'%')
                    ->orWhere('sku', 'like', $search.'%'));
            })
            ->when(filled($filters['status'] ?? null), fn (Builder $query) => $query->where('status', $filters['status']))
            ->when(filled($filters['category_id'] ?? null), fn (Builder $query) => $query->whereHas(
                'categories',
                fn (Builder $query) => $query->whereKey((int) $filters['category_id']),
            ))
            ->when(
                filled($filters['minimum_price'] ?? null) || filled($filters['maximum_price'] ?? null),
                fn (Builder $query) => $this->applyCurrentPriceRange(
                    $query,
                    $filters['minimum_price'] ?? null,
                    $filters['maximum_price'] ?? null,
                ),
            )
            ->when(($filters['selected_only'] ?? false), fn (Builder $query) => $selectedIds
                ? $query->whereKey($selectedIds)
                : $query->whereRaw('1 = 0'))
            ->orderByDesc('id')
            ->cursorPaginate(
                perPage: 20,
                cursor: filled($filters['cursor'] ?? null)
                    ? Cursor::fromEncoded($filters['cursor'])
                    : null,
            );
    }

    public function metadata(): array
    {
        return [
            'categories' => Category::query()
                ->where('module_key', 'ecommerce')
                ->where('status', true)
                ->orderBy('name')
                ->limit(500)
                ->get(['id', 'name']),
            'brands' => EcommerceProduct::query()
                ->whereNotNull('brand')
                ->where('brand', '!=', '')
                ->distinct()
                ->orderBy('brand')
                ->limit(250)
                ->pluck('brand')
                ->values(),
        ];
    }

    public function options(array $filters): array
    {
        $selectedIds = collect($filters['selected_ids'] ?? [])->map(fn ($id): int => (int) $id);

        return EcommerceCollection::query()
            ->select(['id', 'name', 'mode', 'visibility'])
            ->where('mode', 'manual')
            ->where(function (Builder $query) use ($filters, $selectedIds): void {
                $query->where(function (Builder $query) use ($filters): void {
                    $query->active()
                        ->when(filled($filters['search'] ?? null), fn (Builder $query) => $query->where('name', 'like', '%'.trim((string) $filters['search']).'%'));
                });

                if ($selectedIds->isNotEmpty()) {
                    $query->orWhereIn('id', $selectedIds);
                }
            })
            ->orderBy('name')
            ->limit(100)
            ->get()
            ->map(fn (EcommerceCollection $collection): array => [
                'id' => $collection->id,
                'title' => $collection->name,
                'mode' => $collection->mode,
                'visibility' => $collection->visibility,
            ])
            ->all();
    }

    public function matchingProductsQuery(EcommerceCollection $collection): Builder
    {
        if ($collection->mode === 'manual') {
            return EcommerceProduct::query()
                ->join('ecommerce_collection_product', 'ecommerce_collection_product.product_id', '=', 'ecommerce_products.id')
                ->where('ecommerce_collection_product.collection_id', $collection->id);
        }

        return $this->applyDynamicRules(EcommerceProduct::query(), $collection->rules ?? []);
    }

    public function applyDynamicRules(Builder $query, array $rules): Builder
    {
        $query
            ->when($rules['category_ids'] ?? [], fn (Builder $query, array $ids) => $query->whereHas('categories', fn (Builder $query) => $query->whereKey($ids)))
            ->when($rules['brands'] ?? [], fn (Builder $query, array $brands) => $query->whereIn('brand', $brands))
            ->when(($rules['stock_status'] ?? null) === 'in_stock', fn (Builder $query) => $query->where(fn (Builder $query) => $query
                ->where('stock', '>', 0)
                ->orWhereHas('variants', fn (Builder $query) => $query->where('is_active', true)->where('stock', '>', 0))))
            ->when(($rules['stock_status'] ?? null) === 'out_of_stock', fn (Builder $query) => $query
                ->where('stock', 0)
                ->whereDoesntHave('variants', fn (Builder $query) => $query->where('is_active', true)->where('stock', '>', 0)))
            ->when(($rules['stock_status'] ?? null) === 'low_stock', fn (Builder $query) => $query->where(fn (Builder $query) => $query
                ->whereColumn('stock', '<=', 'low_stock_threshold')
                ->orWhereHas('variants', fn (Builder $query) => $query
                    ->where('is_active', true)
                    ->whereColumn('stock', '<=', 'low_stock_threshold'))))
            ->when($rules['tags'] ?? [], function (Builder $query, array $tags): void {
                foreach ($tags as $tag) {
                    $query->whereJsonContains('tags', $tag);
                }
            });

        return $this->applyCurrentPriceRange(
            $query,
            $rules['minimum_price'] ?? null,
            $rules['maximum_price'] ?? null,
        );
    }

    /**
     * Resolve only products present in the current pricing context. This keeps
     * dynamic collection checks bounded even when the catalog has millions of products.
     *
     * @param  array<int, int>  $collectionIds
     * @param  array<int, int>  $productIds
     * @return array<int, int>
     */
    public function matchingProductIds(array $collectionIds, array $productIds): array
    {
        if (! $collectionIds || ! $productIds) {
            return [];
        }

        $collections = EcommerceCollection::query()
            ->active()
            ->whereKey($collectionIds)
            ->get();
        $matching = DB::table('ecommerce_collection_product')
            ->whereIn('collection_id', $collections->where('mode', 'manual')->modelKeys())
            ->whereIn('product_id', $productIds)
            ->pluck('product_id');

        $dynamicQueries = $collections->where('mode', 'dynamic')
            ->unique(fn (EcommerceCollection $collection): string => hash(
                'sha256',
                json_encode($collection->rules ?? [], JSON_THROW_ON_ERROR),
            ))
            ->map(fn (EcommerceCollection $collection) => $this
                ->matchingProductsQuery($collection)
                ->whereKey($productIds)
                ->selectRaw('ecommerce_products.id as product_id'))
            ->values();
        if ($dynamicQueries->isNotEmpty()) {
            $dynamicQuery = $dynamicQueries->shift();
            $dynamicQueries->each(fn ($query) => $dynamicQuery->unionAll($query));
            $matching->push(...DB::query()
                ->fromSub($dynamicQuery, 'dynamic_collection_products')
                ->distinct()
                ->pluck('product_id'));
        }

        return $matching->map(fn ($id): int => (int) $id)->unique()->values()->all();
    }

    private function applyCurrentPriceRange(Builder $query, mixed $minimum, mixed $maximum): Builder
    {
        if (! filled($minimum) && ! filled($maximum)) {
            return $query;
        }

        return $query->where(function (Builder $query) use ($minimum, $maximum): void {
            $query->where(function (Builder $query) use ($minimum, $maximum): void {
                $query->whereNotNull('sale_price')
                    ->when(filled($minimum), fn (Builder $query) => $query->where('sale_price', '>=', $minimum))
                    ->when(filled($maximum), fn (Builder $query) => $query->where('sale_price', '<=', $maximum));
            })->orWhere(function (Builder $query) use ($minimum, $maximum): void {
                $query->whereNull('sale_price')
                    ->when(filled($minimum), fn (Builder $query) => $query->where('regular_price', '>=', $minimum))
                    ->when(filled($maximum), fn (Builder $query) => $query->where('regular_price', '<=', $maximum));
            });
        });
    }
}
