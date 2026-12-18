<?php

namespace App\Services\Theme;

use App\Models\BuilderTemplate;
use App\Models\BuilderTemplateSection;
use App\Models\Menu;
use App\Models\MenuItem;
use App\Models\Page;
use App\Models\PageBuilderContent;
use App\Services\Builder\DetailsBuilderService;
use Illuminate\Support\Str;

/**
 * Copies the layouts one theme has in the page builder to another theme.
 * Only what the target does not have yet is copied; existing layouts are never overwritten.
 */
class ThemeLayoutCopier
{
    public function __construct(private readonly DetailsBuilderService $details) {}

    /**
     * @return array{pages: int, templates: int, menus: int} number of copied page sections,
     *                                                        details/layout templates and menu assignments
     */
    public function copyMissing(string $source, string $target): array
    {
        return [
            'pages' => $this->copyPageSections($source, $target),
            'templates' => $this->copyTemplates($source, $target),
            'menus' => $this->copyMenuAssignments($source, $target),
        ];
    }

    /** Page layouts are copied per page and locale. */
    private function copyPageSections(string $source, string $target): int
    {
        $owned = PageBuilderContent::withoutGlobalScopes()
            ->where('theme', $target)
            ->select(['page_id', 'locale'])
            ->distinct()
            ->get()
            ->mapWithKeys(fn (PageBuilderContent $row): array => ["{$row->page_id}:{$row->locale}" => true])
            ->all();

        $copied = 0;
        $pageIds = [];
        $now = now();

        PageBuilderContent::withoutGlobalScopes()
            ->where('theme', $source)
            ->chunkById(500, function ($rows) use ($owned, $target, $now, &$copied, &$pageIds): void {
                $inserts = $rows
                    ->reject(fn (PageBuilderContent $row): bool => isset($owned["{$row->page_id}:{$row->locale}"]))
                    ->map(fn (PageBuilderContent $row): array => [
                        'page_id' => $row->page_id,
                        'locale' => $row->locale,
                        'theme' => $target,
                        'widget_type' => $row->widget_type,
                        'title' => $row->title,
                        'subtitle' => $row->subtitle,
                        'content' => $row->getRawOriginal('content'),
                        'settings' => $row->getRawOriginal('settings'),
                        'sort_order' => $row->sort_order,
                        'created_at' => $now,
                        'updated_at' => $now,
                    ])
                    ->values()
                    ->all();

                if ($inserts !== []) {
                    PageBuilderContent::withoutGlobalScopes()->insert($inserts);
                    $copied += count($inserts);
                    $pageIds = [...$pageIds, ...array_column($inserts, 'page_id')];
                }
            });

        // Raw inserts fire no model events: version the pages so a layout cached earlier (e.g. by a preview) is dropped.
        Page::query()->whereIn('id', array_unique($pageIds))->update(['render_version' => (string) Str::uuid()]);

        return $copied;
    }

    /** Details/layout templates are copied per module, context and locale, with all their sections. */
    private function copyTemplates(string $source, string $target): int
    {
        $owned = BuilderTemplate::withoutGlobalScopes()
            ->where('theme', $target)
            ->get(['module', 'context', 'locale'])
            ->mapWithKeys(fn (BuilderTemplate $template): array => [$this->templateKey($template) => true])
            ->all();

        $copied = 0;
        $contexts = [];

        BuilderTemplate::withoutGlobalScopes()
            ->where('theme', $source)
            ->with(['sections' => fn ($query) => $query->withoutGlobalScopes()])
            ->get()
            ->reject(fn (BuilderTemplate $template): bool => isset($owned[$this->templateKey($template)]))
            ->each(function (BuilderTemplate $template) use ($target, &$copied, &$contexts): void {
                $clone = BuilderTemplate::withoutGlobalScopes()->create([
                    ...$template->only(['name', 'module', 'context', 'locale', 'status', 'is_system', 'published_at']),
                    'theme' => $target,
                ]);

                $template->sections->each(function (BuilderTemplateSection $section) use ($clone): void {
                    $clone->sections()->create($section->only([
                        'scope_type', 'entity_type', 'entity_id', 'section_key',
                        'published_data', 'published_sort_order', 'published_at', 'updated_by',
                    ]));
                });

                $contexts[] = $template->context;
                $copied++;
            });

        foreach (array_unique($contexts) as $context) {
            $this->details->invalidatePublishedTemplateCache($context);
        }

        return $copied;
    }

    /** A menu assigned to a location (e.g. the site header) is duplicated for the target theme. */
    private function copyMenuAssignments(string $source, string $target): int
    {
        $assigned = Menu::query()->where('theme', $target)->whereNotNull('location')->pluck('location')->all();
        $copied = 0;

        Menu::query()
            ->where('theme', $source)
            ->whereNotNull('location')
            ->whereNotIn('location', $assigned)
            ->with('items')
            ->get()
            ->each(function (Menu $menu) use ($target, &$copied): void {
                $clone = $menu->replicate()->fill(['theme' => $target]);
                $clone->save();

                $ids = [];
                foreach ($menu->items as $item) {
                    $ids[$item->id] = $clone->items()->create($item->replicate(['menu_id', 'parent_id'])->getAttributes())->id;
                }
                foreach ($menu->items->whereNotNull('parent_id') as $item) {
                    MenuItem::query()->whereKey($ids[$item->id])->update(['parent_id' => $ids[$item->parent_id] ?? null]);
                }

                $copied++;
            });

        return $copied;
    }

    private function templateKey(BuilderTemplate $template): string
    {
        return "{$template->module}:{$template->context}:{$template->locale}";
    }
}
