<?php

namespace App\Services\Theme;

use App\Models\BuilderTemplate;
use App\Models\Menu;
use App\Models\Page;
use App\Models\PageBuilderContent;
use App\Models\PageTranslation;
use App\Services\Builder\BuilderBlockRegistryService;
use App\Services\Builder\DetailsBuilderService;
use App\Services\Builder\PageBuilderService;
use App\Services\MenuService;
use Illuminate\Support\Facades\DB;
use InvalidArgumentException;

/**
 * Imports the demo content a theme ships in its demo/ folder (see ThemeDemoStore for the layout):
 * menus first, then pages and templates, which may reference menus as "@menu:<title>".
 */
class ThemeDemoImporter
{
    public const MODE_MISSING = 'missing';

    public const MODE_REPLACE = 'replace';

    public const MENU_REFERENCE = '@menu:';

    /** The kinds of demo content a theme can ship. */
    public const PARTS = ['menus', 'pages', 'templates'];

    public function __construct(
        private readonly ThemeRegistryService $themes,
        private readonly PageBuilderService $pages,
        private readonly DetailsBuilderService $templates,
    ) {}

    /**
     * - "missing": anything the theme already has (a page layout, template or menu) is left alone.
     * - "replace": the theme's version of the demo content is rebuilt.
     * Content of other themes is never touched.
     *
     * @param  list<string>  $parts  which kinds of demo content to import (all by default)
     * @param  list<string>  $slugs  only these pages are imported (all by default)
     * @return int number of demo items (menus, pages, templates) written
     */
    public function import(string $theme, string $mode = self::MODE_MISSING, array $parts = self::PARTS, array $slugs = []): int
    {
        if (! in_array($mode, [self::MODE_MISSING, self::MODE_REPLACE], true)) {
            throw new InvalidArgumentException("Unknown demo import mode [{$mode}].");
        }

        $themePath = $this->themes->path($theme);

        if ($themePath === null || ! ThemeDemoStore::exists($themePath)) {
            return 0;
        }

        $demo = ThemeDemoStore::read($themePath);
        $written = 0;

        ActiveTheme::using($theme, function () use ($demo, $mode, $parts, $slugs, &$written): void {
            DB::transaction(function () use ($demo, $mode, $parts, $slugs, &$written): void {
                // Menus first: pages and templates may reference them.
                foreach (in_array('menus', $parts, true) ? $demo['menus'] : [] as $menu) {
                    $written += (int) $this->importMenu($menu, $mode);
                }
                foreach (in_array('pages', $parts, true) ? $demo['pages'] : [] as $page) {
                    if ($slugs !== [] && ! in_array($page['slug'], $slugs, true)) {
                        continue;
                    }

                    $written += (int) $this->importPage($page, $mode);
                }
                foreach (in_array('templates', $parts, true) ? $demo['templates'] : [] as $template) {
                    $written += (int) $this->importTemplate($template, $mode);
                }
            });
        });

        BuilderBlockRegistryService::clearCache();

        return $written;
    }

    /** @param array<string, mixed> $definition */
    private function importMenu(array $definition, string $mode): bool
    {
        $menu = Menu::query()
            ->where('title', $definition['title'])
            ->where('theme', ActiveTheme::key())
            ->first();

        if ($menu && $mode === self::MODE_MISSING) {
            return false;
        }

        $menu ??= Menu::query()->create([
            'title' => $definition['title'],
            'sort_order' => $definition['sort_order'] ?? 0,
        ]);
        // parent_id is a self reference: detach first so a bulk delete removes every row.
        $menu->items()->update(['parent_id' => null]);
        $menu->items()->delete();
        $this->createMenuItems($menu, $definition['items'] ?? []);

        $location = $definition['location'] ?? null;

        if ($location) {
            $assigned = Menu::query()->where('location', $location)->where('theme', ActiveTheme::key())->whereKeyNot($menu->getKey());

            if ($mode === self::MODE_REPLACE || ! $assigned->exists()) {
                $assigned->update(['location' => null]);
                $menu->update(['location' => $location]);
            }
        }

        MenuService::forgetPublicCache($location);

        return true;
    }

    /**
     * Menu items are stored flat in depth-first order (a parent, its children, the next parent).
     *
     * @param  array<int, array<string, mixed>>  $items
     */
    private function createMenuItems(Menu $menu, array $items, ?int $parentId = null, int $depth = 0, int &$position = 0): void
    {
        foreach ($items as $item) {
            $created = $menu->items()->create([
                'parent_id' => $parentId,
                'title' => $item['title'],
                'type' => 'custom',
                'url' => $item['url'] ?? '#',
                'image_url' => $item['image_url'] ?? null,
                'target' => $item['target'] ?? null,
                'mega' => (bool) ($item['mega'] ?? false),
                'mega_column' => $item['mega_column'] ?? null,
                'depth' => $depth,
                'sort_order' => $position++,
            ]);

            $this->createMenuItems($menu, $item['children'] ?? [], $created->id, $depth + 1, $position);
        }
    }

    /** @param array<string, mixed> $definition */
    private function importPage(array $definition, string $mode): bool
    {
        $page = Page::query()->firstOrCreate(
            ['slug' => $definition['slug']],
            [
                'name' => $definition['name'],
                'type' => $definition['type'] ?? 'custom',
                'display_type' => 'builder',
                'is_home' => (bool) ($definition['is_home'] ?? false),
                'is_system' => (bool) ($definition['is_system'] ?? false),
                'status' => 1,
                'published_at' => now(),
            ]
        );

        // A module's own page (e.g. the Ecommerce module's /products) is never overwritten by a theme's static demo of it.
        if ($page->is_system && ! ($definition['is_system'] ?? false)) {
            return false;
        }

        $imported = false;

        foreach ($definition['layouts'] ?? [] as $locale => $sections) {
            $hasLayout = PageBuilderContent::query()
                ->where('page_id', $page->id)
                ->where('locale', $locale)
                ->exists();

            if ($hasLayout && $mode === self::MODE_MISSING) {
                continue;
            }

            $this->pages->save($page->id, $locale, $this->resolveMenus($sections), 'none');
            $this->saveTranslation($page, $locale, $definition['translations'][$locale] ?? []);
            $imported = true;
        }

        return $imported;
    }

    /** @param array<string, string> $translation */
    private function saveTranslation(Page $page, string $locale, array $translation): void
    {
        if ($translation === []) {
            return;
        }

        PageTranslation::query()->updateOrCreate(
            ['page_id' => $page->id, 'locale' => $locale],
            $translation
        );
    }

    /** @param array<string, mixed> $definition */
    private function importTemplate(array $definition, string $mode): bool
    {
        $exists = BuilderTemplate::query()
            ->where('module', $definition['module'])
            ->where('context', $definition['context'])
            ->where('locale', $definition['locale'])
            ->whereHas('sections')
            ->exists();

        if ($exists && $mode === self::MODE_MISSING) {
            return false;
        }

        $sections = $this->resolveMenus($definition['sections']);
        $template = $this->templates->ensureTemplate(
            $definition['module'],
            $definition['context'],
            $definition['locale'],
            $definition['name'],
            $sections
        );

        $this->templates->saveTemplate($template, $sections, null, 'none');

        return true;
    }

    /**
     * Replaces "@menu:<title>" values with the id of the theme's menu of that title.
     */
    private function resolveMenus(mixed $node): mixed
    {
        if (is_string($node) && str_starts_with($node, self::MENU_REFERENCE)) {
            $menu = Menu::query()
                ->where('title', substr($node, strlen(self::MENU_REFERENCE)))
                ->where('theme', ActiveTheme::key())
                ->first();

            return $menu ? (string) $menu->id : '';
        }

        return is_array($node) ? array_map(fn (mixed $child): mixed => $this->resolveMenus($child), $node) : $node;
    }
}
