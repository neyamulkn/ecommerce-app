<?php

namespace Modules\MultiVendor\Services;

use App\Models\Module;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Cache;

class SellerNavigationService
{
    public function forPermissions(array $permissionKeys, bool $isOwner): array
    {
        $permissionLookup = array_fill_keys($permissionKeys, true);

        return $this->tree()
            ->map(fn (Module $module): ?array => $this->menuItem($module, $permissionLookup, $isOwner))
            ->filter()
            ->values()
            ->all();
    }

    private function tree(): Collection
    {
        $version = Cache::get('sidebar_cache_version', '1');

        return Cache::remember("seller_navigation_tree:{$version}", 900, function (): Collection {
            $modules = Module::query()
                ->select([
                    'id',
                    'parent_id',
                    'slug',
                    'name',
                    'icon',
                    'route',
                    'page',
                    'sort_order',
                ])
                ->where('module_for', 'seller')
                ->where('is_active', true)
                ->where('show_in_sidebar', true)
                ->orderBy('sort_order')
                ->orderBy('id')
                ->get();

            return $this->buildTree($modules);
        });
    }

    private function buildTree(Collection $modules, ?int $parentId = null): Collection
    {
        return $modules
            ->filter(fn (Module $module): bool => (int) ($module->parent_id ?? 0) === (int) ($parentId ?? 0))
            ->map(function (Module $module) use ($modules): Module {
                $module->setRelation('children', $this->buildTree($modules, (int) $module->id));

                return $module;
            })
            ->values();
    }

    private function menuItem(Module $module, array $permissionLookup, bool $isOwner): ?array
    {
        $children = $module->children
            ->map(fn (Module $child): ?array => $this->menuItem($child, $permissionLookup, $isOwner))
            ->filter()
            ->values()
            ->all();

        if ($module->children->isNotEmpty() && $children === []) {
            return null;
        }

        if ($module->children->isEmpty() && ! $isOwner && ! isset($permissionLookup[$module->slug])) {
            return null;
        }

        $item = [
            'id' => $module->id,
            'slug' => $module->slug,
            'label' => $module->name,
            'href' => $module->route ?: null,
            'icon' => $module->icon ?: 'Circle',
            'page' => $module->page,
            'permission' => $module->children->isEmpty() ? $module->slug : null,
        ];

        if ($children !== []) {
            $item['children'] = $children;
        }

        return $item;
    }
}
