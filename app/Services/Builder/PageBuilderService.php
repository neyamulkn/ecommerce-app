<?php

namespace App\Services\Builder;

use App\Models\Language;
use App\Models\Page;
use App\Models\PageBuilderContent;
use App\Services\Theme\ActiveTheme;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class PageBuilderService
{
    public function __construct(
        private readonly BuilderStructureSynchronizer $structures
    ) {}

    public function save(int $pageId, string $locale, array $sections, string $syncMode): Collection
    {
        return DB::transaction(function () use ($pageId, $locale, $sections, $syncMode): Collection {
            $page = Page::query()->findOrFail($pageId);
            $sourceSections = $this->normalizeSections($sections, $pageId, $locale);
            $saved = $this->replaceSections($pageId, $locale, $sourceSections);

            if ($syncMode === 'structure_only') {
                $this->syncLocales($pageId, $locale, $sourceSections);
            }

            Page::query()->whereKey($page->id)->update([
                'published_at' => now(),
                'render_version' => (string) Str::uuid(),
                'updated_at' => now(),
            ]);

            return $saved;
        });
    }

    private function syncLocales(int $pageId, string $sourceLocale, array $sourceSections): void
    {
        $locales = PageBuilderContent::query()
            ->where('page_id', $pageId)
            ->where('locale', '!=', $sourceLocale)
            ->distinct()
            ->pluck('locale')
            ->merge(Language::query()->where('status', true)->pluck('code'))
            ->push(defaultLang())
            ->filter(fn ($locale): bool => is_string($locale) && $locale !== '' && $locale !== $sourceLocale)
            ->unique()
            ->values();

        foreach ($locales as $targetLocale) {
            $targetSections = $this->sections($pageId, $targetLocale)
                ->map(fn (PageBuilderContent $section): array => $this->normalizeSection([
                    'id' => $section->id,
                    'widget_type' => $section->widget_type,
                    'content' => is_array($section->content) ? $section->content : [],
                    'settings' => is_array($section->settings) ? $section->settings : [],
                ], $pageId, $section->sort_order, $targetLocale))
                ->all();
            $synced = collect($this->structures->sections($sourceSections, $targetSections))
                ->map(fn (array $section, int $index): array => $this->normalizeSection(
                    $section,
                    $pageId,
                    $index,
                    $targetLocale
                ))
                ->all();

            $this->replaceSections($pageId, $targetLocale, $synced, false);
        }
    }

    private function replaceSections(
        int $pageId,
        string $locale,
        array $incomingSections,
        bool $returnSaved = true
    ): Collection {
        $timestamp = now();
        $theme = ActiveTheme::key();
        $rows = collect($incomingSections)
            ->values()
            ->map(function (array $section, int $index) use ($pageId, $locale, $theme, $timestamp): array {
                $normalized = $this->normalizeSection($section, $pageId, $index, $locale);

                return [
                    'page_id' => $pageId,
                    'locale' => $locale,
                    'theme' => $theme,
                    'widget_type' => $normalized['widget_type'],
                    'content' => json_encode($normalized['content'], JSON_THROW_ON_ERROR),
                    'settings' => json_encode($normalized['settings'], JSON_THROW_ON_ERROR),
                    'sort_order' => $index,
                    'created_at' => $timestamp,
                    'updated_at' => $timestamp,
                ];
            })
            ->all();

        if ($rows !== []) {
            PageBuilderContent::query()->upsert(
                $rows,
                ['page_id', 'locale', 'theme', 'sort_order'],
                ['widget_type', 'content', 'settings', 'updated_at']
            );
        }

        $delete = PageBuilderContent::query()
            ->where('page_id', $pageId)
            ->where('locale', $locale);
        if ($rows !== []) {
            $delete->where('sort_order', '>=', count($rows));
        }
        $delete->delete();

        return $returnSaved
            ? $this->sections($pageId, $locale, true)
            : collect();
    }

    private function sections(int $pageId, string $locale, bool $withWidgets = false): Collection
    {
        return PageBuilderContent::query()
            ->where('page_id', $pageId)
            ->where('locale', $locale)
            ->orderBy('sort_order')
            ->when($withWidgets, fn ($query) => $query->with('widget:type,content,settings'))
            ->get();
    }

    private function normalizeSections(array $sections, int $pageId, string $locale): array
    {
        return collect($sections)
            ->filter(fn ($section): bool => is_array($section))
            ->values()
            ->map(fn (array $section, int $index): array => $this->normalizeSection(
                $section,
                $pageId,
                $index,
                $locale
            ))
            ->all();
    }

    private function normalizeSection(array $section, int $pageId, int $index, string $locale): array
    {
        $content = is_array($section['content'] ?? null) ? $section['content'] : [];
        $settings = is_array($section['settings'] ?? null) ? $section['settings'] : [];

        if (is_array($section['layout'] ?? null)) {
            $content['layout'] = $section['layout'];
        }
        if (is_array($section['columns'] ?? null)) {
            $content['columns'] = $section['columns'];
        }

        $widgetType = $section['widget_type'] ?? $section['type'] ?? null;
        if (! $widgetType && is_array($content['columns'] ?? null)) {
            $widgetType = 'SectionLayout';
        }

        return [
            'id' => $section['id'] ?? "section-{$index}",
            'page_id' => $pageId,
            'locale' => $locale,
            'widget_type' => $widgetType ?: 'SectionLayout',
            'content' => $content,
            'settings' => $settings,
            'sort_order' => $index,
            'layout' => is_array($content['layout'] ?? null) ? $content['layout'] : null,
            'columns' => is_array($content['columns'] ?? null) ? $content['columns'] : null,
        ];
    }
}
