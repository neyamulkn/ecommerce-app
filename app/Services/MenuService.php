<?php

namespace App\Services;

use App\Models\Menu;
use App\Models\MenuItem;
use App\Services\Theme\ActiveTheme;
use App\Services\Theme\ThemeRegistryService;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class MenuService
{
    public function publicByLocation(string $location): ?array
    {
        return Cache::rememberForever(self::publicCacheKey($location), function () use ($location): ?array {
            // The active theme's assignment wins; the base theme's one is the fallback.
            $menu = Menu::query()
                ->where('location', $location)
                ->whereIn('theme', [ActiveTheme::key(), ActiveTheme::BASE])
                ->orderByRaw('CASE WHEN theme = ? THEN 0 ELSE 1 END', [ActiveTheme::key()])
                ->orderBy('sort_order')
                ->first();

            return $menu ? $this->publicPayload($menu, $location) : null;
        });
    }

    public function publicPayload(Menu $menu, ?string $location = null): array
    {
        $items = $menu->items()->get();

        return [
            'status' => true,
            'location' => $location ?? $menu->location,
            'menu' => [
                'id' => $menu->id,
                'title' => $menu->title,
                'location' => $menu->location,
                'menu_type' => $menu->menu_type,
                'settings' => $menu->settings,
                'sort_order' => $menu->sort_order,
            ],
            'items' => $this->buildTree($items),
            'version' => $this->version($location ?? $menu->location),
        ];
    }

    public function locationOptions(): array
    {
        return [
            ['value' => Menu::LOCATION_HEADER_PRIMARY, 'label' => 'Site Header'],
            ['value' => Menu::LOCATION_HEADER_TOP, 'label' => 'Header Top Bar'],
            ['value' => '', 'label' => 'Unassigned'],
        ];
    }

    public function create(array $data): Menu
    {
        return DB::transaction(function () use ($data): Menu {
            $location = ($data['location'] ?? null) ?: null;
            $this->releaseLocation($location);

            return Menu::query()->create([
                'title' => $data['title'],
                'location' => $location,
                'theme' => ActiveTheme::key(),
            ]);
        });
    }

    public function updateDetails(Menu $menu, array $data): Menu
    {
        return DB::transaction(function () use ($menu, $data): Menu {
            $location = ($data['location'] ?? null) ?: null;

            $this->releaseLocation($location, $menu);
            $menu->update([
                'title' => $data['title'],
                'location' => $location,
                // A menu assigned to a location belongs to the theme that is active while assigning it.
                'theme' => $location ? ActiveTheme::key() : $menu->theme,
            ]);

            return $menu->refresh();
        });
    }

    public function updateItems(Menu $menu, array $items): Menu
    {
        $updated = DB::transaction(function () use ($menu, $items): Menu {
            $menuItemIds = $menu->items()->pluck('id')->all();

            foreach ($items as $index => $item) {
                $menu->items()->whereKey($item['id'])->update([
                    'parent_id' => in_array($item['parent_id'] ?? null, $menuItemIds, true)
                        ? $item['parent_id']
                        : null,
                    'sort_order' => $index,
                    'depth' => $item['depth'],
                    'title' => $item['title'],
                    'url' => $item['url'] ?? '#',
                    'image_url' => $item['image_url'] ?? null,
                    'target' => ! empty($item['target']) ? '_blank' : null,
                    'mega' => ! empty($item['mega']),
                    'mega_column' => ! empty($item['mega']) ? ($item['mega_column'] ?? null) : null,
                ]);
            }

            return $menu->refresh();
        });

        self::forgetPublicCache($menu->location);

        return $updated;
    }

    public static function forgetPublicCache(?string $location): void
    {
        if (! $location) return;

        // The cached menu of every theme may be this one (base theme fallback).
        foreach (app(ThemeRegistryService::class)->keys() as $theme) {
            Cache::forget(self::publicCacheKey($location, $theme));
        }
        Cache::forever(self::versionCacheKey($location), (string) Str::uuid());
        CacheManagementService::touchSettingsVersion();
    }

    private static function publicCacheKey(string $location, ?string $theme = null): string
    {
        return 'frontend:menu:'.($theme ?? ActiveTheme::key()).":{$location}";
    }

    private static function versionCacheKey(string $location): string
    {
        return "frontend:menu:version:{$location}";
    }

    private function version(?string $location): string
    {
        return $location
            ? ActiveTheme::key().':'.Cache::rememberForever(self::versionCacheKey($location), fn (): string => '1')
            : '1';
    }

    private function releaseLocation(?string $location, ?Menu $except = null): void
    {
        if ($location === null) {
            return;
        }

        Menu::query()
            ->when($except, fn ($query) => $query->whereKeyNot($except->getKey()))
            ->where('location', $location)
            ->where('theme', ActiveTheme::key())
            ->update(['location' => null]);
    }

    private function buildTree($items, ?int $parentId = null): array
    {
        return $items
            ->filter(fn (MenuItem $item) => $item->parent_id === $parentId)
            ->sortBy('sort_order')
            ->values()
            ->map(fn (MenuItem $item): array => [
                'id' => $item->id,
                'menu_id' => $item->menu_id,
                'parent_id' => $item->parent_id,
                'title' => $item->title,
                'type' => $item->type,
                'url' => $item->url,
                'image_url' => $item->image_url,
                'target' => $item->target,
                'depth' => $item->depth,
                'sort_order' => $item->sort_order,
                'mega' => (bool) $item->mega,
                'mega_column' => $item->mega_column,
                'children' => $this->buildTree($items, $item->id),
            ])
            ->all();
    }
}
