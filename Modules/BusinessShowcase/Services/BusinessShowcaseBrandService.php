<?php

namespace Modules\BusinessShowcase\Services;

use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Support\Str;
use Modules\BusinessShowcase\Models\BusinessShowcaseBrand;

class BusinessShowcaseBrandService
{
    public function paginate(array $filters): LengthAwarePaginator
    {
        return BusinessShowcaseBrand::query()
            ->withCount('products')
            ->when($filters['search'] ?? null, function ($query, string $search): void {
                $query->where(fn ($query) => $query
                    ->where('name', 'like', "%{$search}%")
                    ->orWhere('slug', 'like', "%{$search}%"));
            })
            ->when(isset($filters['status']), fn ($query) => $query->where('status', (bool) $filters['status']))
            ->orderBy('sort_order')
            ->orderBy('name')
            ->paginate(min(max((int) ($filters['per_page'] ?? 15), 1), 100));
    }

    public function create(array $data): BusinessShowcaseBrand
    {
        $data['slug'] = $this->uniqueSlug($data['slug'] ?? $data['name']);

        return BusinessShowcaseBrand::create($data)->loadCount('products');
    }

    public function update(BusinessShowcaseBrand $brand, array $data): BusinessShowcaseBrand
    {
        $data['slug'] = $this->uniqueSlug($data['slug'] ?? $data['name'], $brand->id);
        $brand->update($data);

        return $brand->fresh()->loadCount('products');
    }

    public function delete(BusinessShowcaseBrand $brand): void
    {
        $brand->delete();
    }

    private function uniqueSlug(string $value, ?int $ignoreId = null): string
    {
        $base = Str::slug($value) ?: 'brand';
        $slug = $base;
        $suffix = 2;

        while (BusinessShowcaseBrand::withTrashed()
            ->where('slug', $slug)
            ->when($ignoreId, fn ($query) => $query->where('id', '!=', $ignoreId))
            ->exists()) {
            $slug = "{$base}-{$suffix}";
            $suffix++;
        }

        return $slug;
    }
}
