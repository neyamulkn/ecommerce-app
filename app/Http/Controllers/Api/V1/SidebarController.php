<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\Module;
use App\Services\CacheManagementService;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

class SidebarController extends Controller
{
    public function index(Request $request)
    {
        $user = $request->user();

        if (! $user) {
            return response()->json(['menus' => []], 401);
        }

        $isSuperAdmin = $user->isSuperAdmin();
        $cacheKey = "sidebar_user_{$user->id}";
        $adminPrefix = '/'.config('app.admin_prefix', 'admin').'/';
        // Cache::forget($cacheKey); // Clear cache for testing; remove in production
        $sidebarData = Cache::remember($cacheKey, 1800, function () use ($user, $isSuperAdmin, $adminPrefix) {
            $userPermissionKeys = $isSuperAdmin ? [] : $user->getPermissionKeys();

            $modules = Cache::remember('sidebar_data_tree', 900, function () {
                $modules = Module::query()
                    ->where('module_for', 'admin')
                    ->where('is_active', true)
                    ->where('show_in_sidebar', true)
                    ->orderBy('sort_order', 'asc')
                    ->orderBy('id', 'asc')
                    ->get();

                return $this->buildModuleTree($modules);
            });

            return $modules->map(
                fn (Module $module) => $this->sidebarMenuItem($module, $userPermissionKeys, $isSuperAdmin, $adminPrefix)
            )->filter()->values()->toArray();
        });

        $cacheVersion = Cache::remember('sidebar_cache_version', 3600, fn () => now()->timestamp);

        return response()->json([
            'menus' => $sidebarData,
            'cache_version' => $cacheVersion,
        ]);
    }

    public function sidebarMenu(): JsonResponse
    {
        $groups = $this->groupedSidebarMenuTree();

        return ApiResponse::success([
            'groups' => $groups,
            'modules' => $groups,
        ]);
    }

    public function storeSidebarMenu(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'name' => ['required', 'string', 'max:255'],
            'slug' => ['nullable', 'string', 'max:255', 'alpha_dash', Rule::unique('modules', 'slug')],
            'icon' => ['nullable', 'string', 'max:255'],
            'route' => ['nullable', 'string', 'max:255'],
            'page' => ['nullable', 'string', 'max:255'],
            'sidebar_group' => ['nullable', 'string', 'max:255'],
            'parent_id' => ['nullable', 'integer', 'exists:modules,id'],
            'sort_order' => ['nullable', 'integer', 'min:0'],
            'show_in_sidebar' => ['nullable', 'boolean'],
            'is_active' => ['nullable', 'boolean'],
        ]);

        $this->ensureSidebarDestination($validated['route'] ?? null);

        $module = Module::create([
            'parent_id' => $validated['parent_id'] ?? null,
            'slug' => createSlug('modules', $validated['slug'] ?? $validated['name']),
            'name' => $validated['name'],
            'icon' => $validated['icon'] ?? null,
            'route' => $this->normalizeSidebarRoute($validated['route'] ?? null),
            'page' => $validated['page'] ?? null,
            'sidebar_group' => $validated['sidebar_group'] ?? null,
            'module_for' => 'admin',
            'sort_order' => $validated['sort_order'] ?? 0,
            'is_active' => $validated['is_active'] ?? true,
            'show_in_sidebar' => $validated['show_in_sidebar'] ?? true,
            'is_custom_item' => true,
        ]);

        CacheManagementService::refreshSidebarAccessCache();

        return ApiResponse::success([
            'module' => $this->sidebarMenuNode($module->fresh()),
        ], 'Sidebar menu item created.', 201);
    }

    public function updateSidebarMenu(Request $request, Module $module): JsonResponse
    {
        $validated = $request->validate([
            'name' => ['required', 'string', 'max:255'],
            'icon' => ['nullable', 'string', 'max:255'],
            'route' => ['nullable', 'string', 'max:255'],
            'page' => ['nullable', 'string', 'max:255'],
            'sidebar_group' => ['nullable', 'string', 'max:255'],
            'show_in_sidebar' => ['nullable', 'boolean'],
            'is_active' => ['nullable', 'boolean'],
        ]);

        if ($module->is_custom_item && ! $module->children()->exists()) {
            $this->ensureSidebarDestination($validated['route'] ?? null);
        }

        $sidebarGroup = $this->normalizeSidebarGroup($validated['sidebar_group'] ?? null);

        $module->update([
            'name' => $validated['name'],
            'icon' => $validated['icon'] ?? null,
            'route' => $module->is_custom_item ? $this->normalizeSidebarRoute($validated['route'] ?? null) : $module->route,
            'page' => $module->is_custom_item ? ($validated['page'] ?? null) : $module->page,
            'sidebar_group' => $sidebarGroup,
            'show_in_sidebar' => $validated['show_in_sidebar'] ?? $module->show_in_sidebar,
            'is_active' => $validated['is_active'] ?? $module->is_active,
        ]);

        if ($module->parent_id === null) {
            $this->updateDescendantSidebarGroup($module->id, $sidebarGroup);
        }

        CacheManagementService::refreshSidebarAccessCache();

        return ApiResponse::success([
            'module' => $this->sidebarMenuNode($module->fresh('children')),
        ], 'Sidebar menu item updated.');
    }

    public function destroySidebarMenu(Module $module): JsonResponse
    {
        if (! $module->is_custom_item) {
            return ApiResponse::error('Only custom sidebar menu items can be deleted.', 422);
        }

        if ($module->children()->exists()) {
            return ApiResponse::error('Move or remove child menu items before deleting this menu item.', 422);
        }

        $module->delete();

        CacheManagementService::refreshSidebarAccessCache();

        return ApiResponse::success([
            'groups' => $this->groupedSidebarMenuTree(),
        ], 'Sidebar menu item deleted.');
    }

    public function reorderSidebarMenu(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'groups' => ['required', 'array'],
            'groups.*.title' => ['nullable', 'string', 'max:255'],
            'groups.*.items' => ['present', 'array'],
            'groups.*.items.*.id' => ['required', 'integer', 'exists:modules,id'],
            'groups.*.items.*.children' => ['nullable', 'array'],
            'groups.*.items.*.children.*.id' => ['required', 'integer', 'exists:modules,id'],
            'groups.*.items.*.children.*.children' => ['nullable', 'array'],
            'groups.*.items.*.children.*.children.*.id' => ['required', 'integer', 'exists:modules,id'],
        ]);

        DB::transaction(function () use ($validated): void {
            $rootSortOrder = 1;

            foreach ($validated['groups'] as $group) {
                $groupTitle = $this->normalizeSidebarGroup($group['title'] ?? null);

                foreach ($group['items'] as $item) {
                    $this->updateSidebarMenuBranch($item, $groupTitle, null, $rootSortOrder);
                    $rootSortOrder++;
                }
            }
        });

        CacheManagementService::refreshSidebarAccessCache();

        return ApiResponse::success([
            'groups' => $this->groupedSidebarMenuTree(),
        ], 'Sidebar menu order saved.');
    }

    public function renameSidebarGroup(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'old_title' => ['required', 'string', 'max:255'],
            'new_title' => ['required', 'string', 'max:255', 'different:old_title'],
        ]);

        Module::query()
            ->where('sidebar_group', $this->normalizeSidebarGroup($validated['old_title']))
            ->update([
                'sidebar_group' => $this->normalizeSidebarGroup($validated['new_title']),
            ]);

        CacheManagementService::refreshSidebarAccessCache();

        return ApiResponse::success([
            'groups' => $this->groupedSidebarMenuTree(),
        ], 'Sidebar group renamed.');
    }

    private function sidebarMenuItem(Module $module, array $userPermissionKeys, bool $isSuperAdmin, string $adminPrefix): ?array
    {
        $childItems = $module->children
            ->map(fn (Module $child) => $this->sidebarMenuItem($child, $userPermissionKeys, $isSuperAdmin, $adminPrefix))
            ->filter()
            ->values()
            ->toArray();

        if ($module->children->count() > 0) {
            if (empty($childItems)) {
                return null;
            }

            return $this->sidebarMenuPayload($module, $adminPrefix, $childItems);
        }

        if (! $isSuperAdmin && ! in_array($module->slug, $userPermissionKeys, true)) {
            return null;
        }

        return $this->sidebarMenuPayload($module, $adminPrefix);
    }

    private function sidebarMenuPayload(Module $module, string $adminPrefix, array $items = []): array
    {
        $url = $this->sidebarMenuUrl($module, $adminPrefix);

        return [
            'id' => $module->id,
            'label' => $module->name,
            'title' => $module->name,
            'url' => $url,
            'icon' => $module->icon,
            'page' => $module->page,
            'sidebar_group' => $module->sidebar_group,
            'submenu_layout' => $module->submenu_layout,
            'external' => $this->isExternalSidebarRoute($module->route),
            'items' => $items,
        ];
    }

    private function sidebarMenuUrl(Module $module, string $adminPrefix): string
    {
        $route = trim((string) $module->route);

        if ($route === '') {
            return '#';
        }

        if ($this->isFrontendPageRoute($route)) {
            return '/'.ltrim(substr($route, strlen('frontend:')), '/');
        }

        if ($this->isCustomLinkRoute($route)) {
            $customRoute = trim(substr($route, strlen('custom:')));

            return $customRoute === '' ? '#' : $customRoute;
        }

        return $adminPrefix.ltrim($route, '/');
    }

    private function isFrontendPageRoute(?string $route): bool
    {
        return str_starts_with((string) $route, 'frontend:');
    }

    private function isCustomLinkRoute(?string $route): bool
    {
        return str_starts_with((string) $route, 'custom:');
    }

    private function isExternalSidebarRoute(?string $route): bool
    {
        return $this->isFrontendPageRoute($route) || $this->isCustomLinkRoute($route);
    }

    private function sidebarMenuTree(): array
    {
        $modules = Module::query()
            ->where('module_for', 'admin')
            ->where('show_in_sidebar', true)
            ->orderBy('sort_order', 'asc')
            ->orderBy('id', 'asc')
            ->get();

        return $this->buildModuleTree($modules)
            ->map(fn (Module $module) => $this->sidebarMenuNode($module))
            ->values()
            ->all();
    }

    private function groupedSidebarMenuTree(): array
    {
        return collect($this->sidebarMenuTree())
            ->groupBy(fn (array $module): string => $this->normalizeSidebarGroup($module['sidebar_group'] ?? null) ?? 'UNGROUPED')
            ->map(fn ($items, string $title): array => [
                'title' => $title,
                'items' => $items->values()->all(),
            ])
            ->values()
            ->all();
    }

    private function sidebarMenuNode(Module $module): array
    {
        return [
            'id' => $module->id,
            'parent_id' => $module->parent_id,
            'sidebar_group' => $module->sidebar_group,
            'slug' => $module->slug,
            'name' => $module->name,
            'label' => $module->name,
            'title' => $module->name,
            'icon' => $module->icon,
            'route' => $module->route,
            'page' => $module->page,
            'module_for' => $module->module_for,
            'sort_order' => $module->sort_order,
            'is_active' => (bool) $module->is_active,
            'show_in_sidebar' => (bool) $module->show_in_sidebar,
            'is_custom_item' => (bool) $module->is_custom_item,
            'can_delete' => (bool) $module->is_custom_item,
            'children' => $module->children->map(fn (Module $child) => $this->sidebarMenuNode($child))->values()->all(),
        ];
    }

    private function buildModuleTree($modules)
    {
        return $this->moduleTreeFromGrouped(
            $modules->groupBy(fn (Module $module): string => $module->parent_id ? (string) $module->parent_id : 'root')
        );
    }

    private function moduleTreeFromGrouped($groupedModules, ?int $parentId = null)
    {
        $key = $parentId ? (string) $parentId : 'root';

        return ($groupedModules->get($key) ?? collect())
            ->sortBy(fn (Module $module): string => str_pad((string) $module->sort_order, 10, '0', STR_PAD_LEFT).':'.str_pad((string) $module->id, 10, '0', STR_PAD_LEFT))
            ->values()
            ->map(function (Module $module) use ($groupedModules): Module {
                $module->setRelation('children', $this->moduleTreeFromGrouped($groupedModules, (int) $module->id));

                return $module;
            });
    }

    private function updateSidebarMenuBranch(array $item, ?string $sidebarGroup, ?int $parentId, int $sortOrder): void
    {
        $moduleId = (int) ($item['id'] ?? 0);

        if ($moduleId <= 0) {
            return;
        }

        Module::query()
            ->where('id', $moduleId)
            ->update([
                'sidebar_group' => $sidebarGroup,
                'parent_id' => $parentId,
                'sort_order' => $sortOrder,
            ]);

        foreach (($item['children'] ?? []) as $index => $child) {
            $this->updateSidebarMenuBranch($child, $sidebarGroup, $moduleId, $index + 1);
        }
    }

    private function updateDescendantSidebarGroup(int $parentId, ?string $sidebarGroup): void
    {
        $children = Module::query()
            ->where('parent_id', $parentId)
            ->get();

        foreach ($children as $child) {
            $child->update([
                'sidebar_group' => $sidebarGroup,
            ]);

            $this->updateDescendantSidebarGroup((int) $child->id, $sidebarGroup);
        }
    }

    private function normalizeSidebarGroup(?string $group): ?string
    {
        $group = trim((string) $group);

        return $group === '' ? null : $group;
    }

    private function normalizeSidebarRoute(?string $route): ?string
    {
        $route = trim((string) $route);

        if ($route === '') {
            return null;
        }

        if (! $this->isCustomLinkRoute($route)) {
            return $route;
        }

        $customRoute = trim(substr($route, strlen('custom:')));

        if (preg_match('/^(javascript|data|vbscript):/i', $customRoute)) {
            throw ValidationException::withMessages([
                'route' => 'Custom link uses an unsafe URL scheme.',
            ]);
        }

        return 'custom:'.$customRoute;
    }

    private function ensureSidebarDestination(?string $route): void
    {
        $route = trim((string) $route);
        $destination = $route;

        if ($this->isFrontendPageRoute($route)) {
            $destination = trim(substr($route, strlen('frontend:')));
        } elseif ($this->isCustomLinkRoute($route)) {
            $destination = trim(substr($route, strlen('custom:')));
        }

        if ($destination === '' || $destination === '#') {
            throw ValidationException::withMessages([
                'route' => 'Select a website page or enter a custom link.',
            ]);
        }
    }
}
