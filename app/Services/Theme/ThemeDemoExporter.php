<?php

namespace App\Services\Theme;

use App\Models\BuilderTemplate;
use App\Models\BuilderTemplateSection;
use App\Models\Menu;
use App\Models\MenuItem;
use App\Models\Page;
use App\Models\PageBuilderContent;
use App\Models\PageTranslation;
use Illuminate\Support\Collection;
use RuntimeException;

/**
 * Writes what a theme has in the builders to its demo/ folder (layout: see ThemeDemoStore).
 *
 * menus.json      [{"title": "Main", "location": "header_primary", "items": [{"title": "Home", "url": "/", "children": []}]}]
 * pages/<slug>.json
 *                 {"slug": "about", "name": "About", "type": "custom", "is_home": false, "is_system": false,
 *                  "translations": {"en": {"title": "...", "meta_title": "...", "meta_description": "..."}},
 *                  "layouts": {"en": [{"widget_type": "Hero", "content": {...}, "settings": {...}}]}}
 * templates/<context>.<locale>.json
 *                 {"module": "core", "context": "site-footer", "locale": "en", "name": "Site Footer", "sections": [...]}
 *
 * A "menu_id" value that points at an exported menu is written as "@menu:<title>" so the files are portable.
 */
class ThemeDemoExporter
{
    public function __construct(private readonly ThemeRegistryService $themes) {}

    /**
     * A full export rewrites the whole demo folder (and removes pages/templates the theme no longer has).
     * With $slugs only those pages' files are written; menus, templates and the other pages are left alone.
     *
     * @param  list<string>  $slugs
     * @return array{path: string, menus: int, pages: int, templates: int}
     */
    public function export(string $theme, array $slugs = []): array
    {
        $themePath = $this->themes->path($theme)
            ?? throw new RuntimeException("Theme [{$theme}] is not installed.");
        $partial = $slugs !== [];

        $demo = ActiveTheme::using($theme, function () use ($slugs, $partial): array {
            $menus = Menu::query()->where('theme', ActiveTheme::key())->orderBy('sort_order')->with('items')->get();

            return [
                'menus' => $partial ? [] : $this->menus($menus),
                'pages' => $this->pages($slugs),
                'templates' => $partial ? [] : $this->templates($menus->pluck('title', 'id')),
            ];
        });

        if (! $partial) {
            ThemeDemoStore::writeMenus($themePath, $demo['menus']);
            ThemeDemoStore::writeTemplates($themePath, $demo['templates'], prune: true);
        }
        ThemeDemoStore::writePages($themePath, $demo['pages'], prune: ! $partial);

        return [
            'path' => ThemeDemoStore::directory($themePath),
            'menus' => count($demo['menus']),
            'pages' => count($demo['pages']),
            'templates' => count($demo['templates']),
        ];
    }
    /** @return list<array<string, mixed>> */
    private function menus(Collection $menus): array
    {
        return $menus->map(fn (Menu $menu): array => array_filter([
            'title' => $menu->title,
            'location' => $menu->location,
            'sort_order' => $menu->sort_order,
            'items' => $this->menuItems($menu->items),
        ], fn (mixed $value): bool => $value !== null))->values()->all();
    }

    /** @return list<array<string, mixed>> */
    private function menuItems(Collection $items, ?int $parentId = null): array
    {
        return $items
            ->filter(fn (MenuItem $item): bool => $item->parent_id === $parentId)
            ->sortBy('sort_order')
            ->map(fn (MenuItem $item): array => array_filter([
                'title' => $item->title,
                'url' => $item->url,
                'image_url' => $item->image_url,
                'target' => $item->target,
                'mega' => $item->mega ?: null,
                'mega_column' => $item->mega_column,
                'children' => $this->menuItems($items, $item->id),
            ], fn (mixed $value): bool => $value !== null && $value !== []))
            ->values()
            ->all();
    }

    /** @return list<array<string, mixed>> */
    private function pages(array $slugs): array
    {
        $layouts = PageBuilderContent::query()->orderBy('sort_order')->get()->groupBy('page_id');

        return Page::query()
            ->whereIn('id', $layouts->keys())
            ->when($slugs !== [], fn ($query) => $query->whereIn('slug', $slugs))
            ->orderBy('id')
            ->get()
            ->map(fn (Page $page): array => [
                'slug' => $page->slug,
                'name' => $page->name,
                'type' => $page->type,
                'is_home' => (bool) $page->is_home,
                'is_system' => (bool) $page->is_system,
                'translations' => $this->translations($page),
                'layouts' => $layouts[$page->id]
                    ->groupBy('locale')
                    ->map(fn ($sections): array => $sections
                        ->map(fn (PageBuilderContent $section): array => [
                            'widget_type' => $section->widget_type,
                            'content' => $section->content ?? [],
                            'settings' => $section->settings ?? [],
                        ])
                        ->values()
                        ->all())
                    ->all(),
            ])
            ->values()
            ->all();
    }

    /** @return array<string, array<string, mixed>> */
    private function translations(Page $page): array
    {
        return PageTranslation::query()
            ->where('page_id', $page->id)
            ->get()
            ->mapWithKeys(fn (PageTranslation $translation): array => [
                $translation->locale => array_filter([
                    'title' => $translation->title,
                    'meta_title' => $translation->meta_title,
                    'meta_description' => $translation->meta_description,
                ]),
            ])
            ->all();
    }

    /**
     * @param  Collection<int, string>  $menuTitles  exported menu titles keyed by id
     * @return list<array<string, mixed>>
     */
    private function templates(Collection $menuTitles): array
    {
        return BuilderTemplate::query()
            ->with(['sections' => fn ($query) => $query
                ->where('scope_type', BuilderTemplateSection::SCOPE_TEMPLATE)
                ->whereNotNull('published_data')
                ->orderBy('published_sort_order')])
            ->orderBy('id')
            ->get()
            ->filter(fn (BuilderTemplate $template): bool => $template->sections->isNotEmpty())
            ->map(fn (BuilderTemplate $template): array => [
                'module' => $template->module,
                'context' => $template->context,
                'locale' => $template->locale,
                'name' => $template->name,
                'sections' => $template->sections
                    ->map(fn (BuilderTemplateSection $section): array => $this->referenceMenus($section->published_data, $menuTitles))
                    ->values()
                    ->all(),
            ])
            ->values()
            ->all();
    }

    private function referenceMenus(mixed $node, Collection $menuTitles): mixed
    {
        if (! is_array($node)) {
            return $node;
        }

        foreach ($node as $key => $value) {
            $title = $key === 'menu_id' ? $menuTitles->get((int) $value) : null;

            $node[$key] = $title !== null
                ? ThemeDemoImporter::MENU_REFERENCE.$title
                : $this->referenceMenus($value, $menuTitles);
        }

        return $node;
    }
}
