<?php

namespace App\Services\Builder;

use App\Models\Page;
use App\Models\PageBuilderContent;
use App\Models\PageTranslation;
use App\Services\Theme\ActiveTheme;
use App\Services\Theme\ThemeStyleService;
use App\Services\ContactForms\ContactFormDefinitionService;
use Illuminate\Support\Facades\Cache;

class PublicPageBuilderService
{
    public function __construct(
        private readonly ContactFormDefinitionService $contactForms,
        private readonly ThemeStyleService $themeStyles,
    ) {}

    public function forPath(string $path, string $locale, array $languageCodes): ?array
    {
        $segments = array_values(array_filter(explode('/', trim($path, '/'))));

        if ($segments === []) {
            return $this->find('home', $locale);
        }

        if (count($segments) === 1 && ! in_array($segments[0], ['admin', 'blog', 'login', 'register', 'seller'], true)) {
            return $this->find($segments[0], $locale);
        }

        if (count($segments) === 2 && in_array(strtolower($segments[0]), $languageCodes, true)) {
            return $this->find($segments[1], strtolower($segments[0]));
        }

        return null;
    }

    public function find(string $slug, string $locale): ?array
    {
        $page = Page::query()
            ->select(['id', 'name', 'slug', 'render_version', 'updated_at'])
            ->where('status', 1)
            ->when(
                $slug === 'home',
                fn ($query) => $query
                    ->where(fn ($builder) => $builder
                        ->where('is_home', true)
                        ->orWhere('slug', 'home'))
                    ->orderByDesc('is_home'),
                fn ($query) => $query->where('slug', $slug)
            )
            ->first();

        if (! $page) {
            return null;
        }

        $locale = trim($locale) !== '' ? trim($locale) : defaultLang();
        $fallback = (string) config('app.fallback_locale', 'en');
        // PageBuilderContent and PageTranslation both touch the parent page.
        // One timestamp therefore versions content, SEO, and locale fallbacks
        // without running aggregate queries on every public request.
        // The brand color is part of it: builder content in the theme's own color follows Primary.
        $themeSettings = (array) site_settings('theme_settings', [], null, true);
        $version = sha1(implode('|', [
            (string) $page->render_version,
            $page->updated_at?->toISOString() ?? '',
            (string) ($themeSettings['primary_color'] ?? ''),
        ]));

        return Cache::remember(
            'public_page:'.$page->id.':'.ActiveTheme::key().":{$locale}:{$version}",
            now()->addHour(),
            fn (): array => $this->buildPayload($page, $locale, $fallback, $version, $themeSettings)
        );
    }

    private function buildPayload(Page $page, string $locale, string $fallback, string $version, array $themeSettings = []): array
    {
        $sections = $this->sections($page->id, $locale);
        $usedLocale = $locale;

        if ($sections->isEmpty() && $locale !== $fallback) {
            $sections = $this->sections($page->id, $fallback);
            if ($sections->isNotEmpty()) {
                $usedLocale = $fallback;
            }
        }

        $translation = PageTranslation::query()
            ->where('page_id', $page->id)
            ->whereIn('locale', array_values(array_unique([$locale, $fallback])))
            ->orderByRaw('CASE WHEN locale = ? THEN 0 ELSE 1 END', [$locale])
            ->first();
        $mappedSections = $sections
            ->map(fn (PageBuilderContent $section): array => $this->mapSection($section))
            ->map(fn (array $section): ?array => $this->filterPublicSection($section))
            ->filter()
            ->values()
            ->all();

        return [
            'slug' => $page->slug,
            'locale' => $locale,
            'used_locale' => $usedLocale,
            'version' => $version,
            'meta' => [
                'name' => $page->name,
                'title' => $translation?->meta_title ?: $translation?->title ?: $page->name,
                'description' => $translation?->meta_description,
                'keywords' => $translation?->meta_keywords,
                'image' => $translation?->meta_image,
            ],
            'sections' => $this->themeStyles->recolorBuilderContent(
                $this->contactForms->prepareSections($mappedSections, ['locale' => $usedLocale]),
                $themeSettings,
            ),
        ];
    }

    private function sections(int $pageId, string $locale)
    {
        return PageBuilderContent::layoutFor($pageId, $locale);
    }

    private function mapSection(PageBuilderContent $section): array
    {
        $widget = $section->widget;
        $content = is_array($section->content) ? $section->content : (is_array($widget?->content) ? $widget->content : []);
        $settings = is_array($section->settings) ? $section->settings : (is_array($widget?->settings) ? $widget->settings : []);

        return [
            'id' => $section->id,
            'type' => $section->widget_type ?? $widget?->type,
            'content' => $content,
            'settings' => $settings,
        ];
    }

    private function filterPublicSection(array $section): ?array
    {
        $type = $section['type'] ?? null;
        $content = is_array($section['content'] ?? null) ? $section['content'] : [];

        if (! $this->isActive($section) || ! $this->isActive($content)) {
            return null;
        }

        if ($type === 'SectionLayout' || isset($content['columns'])) {
            $columns = collect($content['columns'] ?? [])
                ->filter(fn ($column) => is_array($column) && $this->isActive($column))
                ->map(function (array $column): array {
                    $column['widgets'] = collect($column['widgets'] ?? [])
                        ->filter(fn ($widget) => is_array($widget)
                            && $this->isActive($widget))
                        ->values()
                        ->all();

                    return $column;
                })
                ->filter(fn (array $column) => count($column['widgets']) > 0)
                ->values()
                ->all();

            if ($columns === []) {
                return null;
            }
            $section['content'] = [...$content, 'columns' => $columns];

            return $section;
        }

        return is_string($type) && $type !== '' ? $section : null;
    }

    private function isActive(array $item): bool
    {
        return ($item['isActive'] ?? true) !== false
            && ($item['settings']['isHidden'] ?? false) !== true;
    }
}
