<?php

namespace App\Services;

use App\Models\Category;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class CategoryService
{
    public function paginate(array $filters): LengthAwarePaginator
    {
        $module = $filters['module'] ?? null;

        return Category::query()
            ->with('parent:id,name,slug,parent_id,module_key')
            ->withCount([
                'children' => function ($query) use ($module): void {
                    $query->when($module, fn ($query, string $module) => $query->where('module_key', $module));
                },
            ])
            ->when($filters['search'] ?? null, function ($query, string $search): void {
                $query->where(function ($query) use ($search): void {
                    $query->where('name', 'like', "%{$search}%")
                        ->orWhere('slug', 'like', "%{$search}%");
                });
            })
            ->when($filters['parent_id'] ?? null, fn ($query, int|string $parentId) => $query->where('parent_id', $parentId))
            ->when($module, fn ($query, string $module) => $query->where('module_key', $module))
            ->when(!$module && ($filters['module_key'] ?? null), fn ($query, string $moduleKey) => $query->where('module_key', $moduleKey))
            ->when(isset($filters['status']), fn ($query) => $query->where('status', (bool) $filters['status']))
            ->orderBy('sort_order')
            ->orderBy('name')
            ->paginate((int) ($filters['per_page'] ?? 15));
    }

    public function options(array $filters = []): Collection
    {
        $tree = filter_var($filters['tree'] ?? false, FILTER_VALIDATE_BOOLEAN);
        $limit = $tree ? null : min(max((int) ($filters['limit'] ?? 25), 1), 50);
        $includeId = $filters['include_id'] ?? null;
        $excludeId = $filters['exclude_id'] ?? null;
        $parentId = $filters['parent_id'] ?? null;
        $module = $filters['module'] ?? null;
        $search = trim((string) ($filters['search'] ?? ''));
        $rootOnly = filter_var($filters['root_only'] ?? false, FILTER_VALIDATE_BOOLEAN);

        $categories = Category::query()
            ->with($tree ? 'parent' : 'parentTree')
            ->withCount([
                'children' => function ($query) use ($module): void {
                    $query->where('status', true)
                        ->when($module, fn ($query, string $module) => $query->where('module_key', $module));
                },
            ])
            ->when($excludeId, fn ($query, int|string $id) => $query->where('id', '!=', $id))
            ->when($parentId, fn ($query, int|string $parentId) => $query->where('parent_id', $parentId))
            ->when($rootOnly, fn ($query) => $query->whereNull('parent_id'))
            ->when($module, fn ($query, string $module) => $query->where('module_key', $module))
            ->when($search !== '', function ($query) use ($search): void {
                $query->where(function ($query) use ($search): void {
                    $query->where('name', 'like', "%{$search}%")
                        ->orWhere('slug', 'like', "%{$search}%")
                        ->orWhereHas('parent', fn ($query) => $query->where('name', 'like', "%{$search}%"));
                });
            })
            ->where('status', true)
            ->orderBy('sort_order')
            ->orderBy('name')
            ->when($limit !== null, fn ($query) => $query->limit($limit))
            ->get();

        if ($includeId && (string) $includeId !== (string) $excludeId && ! $categories->contains('id', (int) $includeId)) {
            $selectedCategory = Category::query()
                ->with('parentTree')
                ->where('status', true)
                ->find($includeId);

            if ($selectedCategory) {
                $categories->prepend($selectedCategory);
            }
        }

        return $categories;
    }

    public function create(array $data): Category
    {
        return DB::transaction(function () use ($data): Category {
            return Category::create($this->normalize($data))->fresh(['parent']);
        });
    }

    public function update(Category $category, array $data): Category
    {
        return DB::transaction(function () use ($category, $data): Category {
            $category->update($this->normalize($data, $category));

            return $category->fresh(['parent']);
        });
    }

    public function delete(Category $category): void
    {
        DB::transaction(function () use ($category): void {
            Category::query()
                ->where('parent_id', $category->id)
                ->update(['parent_id' => $category->parent_id]);

            $category->delete();
        });
    }

    private function normalize(array $data, ?Category $category = null): array
    {
        $data['slug'] = $this->uniqueSlug($data['slug'] ?? $data['name'], $category?->id);
        $data['sort_order'] = $data['sort_order'] ?? 0;
        $data['status'] = $data['status'] ?? true;

        return $data;
    }

    private function uniqueSlug(string $value, ?int $ignoreId = null): string
    {
        $base = Str::slug($value) ?: Str::random(8);
        $slug = $base;
        $counter = 2;

        while (
            Category::query()
                ->withTrashed()
                ->when($ignoreId, fn ($query) => $query->where('id', '!=', $ignoreId))
                ->where('slug', $slug)
                ->exists()
        ) {
            $slug = "{$base}-{$counter}";
            $counter++;
        }

        return $slug;
    }
}
