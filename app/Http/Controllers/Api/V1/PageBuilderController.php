<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\SavePageBuilderRequest;
use App\Models\Page;
use App\Models\PageBuilderContent;
use App\Services\Builder\BuilderBlockRegistryService;
use App\Services\Builder\PageBuilderService;
use App\Services\Builder\PublicPageBuilderService;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class PageBuilderController extends Controller
{
    private function resolveSyncMode(?string $incoming): string
    {
        $mode = is_string($incoming) ? trim($incoming) : '';
        $allowed = ['structure_only', 'none'];

        return in_array($mode, $allowed, true) ? $mode : 'structure_only';
    }

    private function resolveLocale(?string $incoming): string
    {
        return is_string($incoming) && trim($incoming) !== '' ? trim($incoming) : defaultLang();
    }

    private function mapSection(PageBuilderContent $section): array
    {
        $widget = $section->widget;
        $content = is_array($section->content) ? $section->content : (is_array($widget?->content) ? $widget->content : []);
        $settings = is_array($section->settings) ? $section->settings : (is_array($widget?->settings) ? $widget->settings : []);

        return [
            'id' => $section->id,
            'page_id' => $section->page_id,
            'locale' => $section->locale,
            'widget_type' => $section->widget_type,
            'content' => $content,
            'settings' => $settings,
            'sort_order' => $section->sort_order,
            'layout' => isset($content['layout']) && is_array($content['layout']) ? $content['layout'] : null,
            'columns' => isset($content['columns']) && is_array($content['columns']) ? $content['columns'] : null,
            'type' => $section->widget_type ?? $widget?->type,
        ];
    }

    private function getSectionsForLocale(int $pageId, string $locale): array
    {
        $fallback = config('app.fallback_locale', 'en');

        $sections = PageBuilderContent::layoutFor($pageId, $locale);

        if ($sections->isEmpty() && $locale !== $fallback) {
            $fallbackSections = PageBuilderContent::layoutFor($pageId, $fallback);

            if ($fallbackSections->isNotEmpty()) {
                return [$fallbackSections, $fallback];
            }
        }

        return [$sections, $locale];
    }

    public function edit(Request $request, $pageId)
    {
        $locale = $this->resolveLocale($request->query('locale'));

        $page = Page::query()
            ->select(['id', 'name', 'slug'])
            ->findOrFail($pageId);

        $pages = Page::query()
            ->select(['id', 'name'])
            ->orderBy('name')
            ->get();

        [$sectionModels, $usedLocale] = $this->getSectionsForLocale((int) $pageId, $locale);
        $sections = $sectionModels->map(fn ($section) => $this->mapSection($section));

        return response()->json([
            'page' => $page,
            'pages' => $pages,
            'locale' => $locale,
            'used_locale' => $usedLocale,
            'sections' => $sections,
        ]);
    }

    public function widgetSources(BuilderBlockRegistryService $registry): JsonResponse
    {
        return response()->json([
            'success' => true,
            'message' => 'Builder widget sources loaded successfully.',
            'data' => $registry->sources(),
        ]);
    }

    // GET /api/pages/{slug}
    public function show(Request $request, PublicPageBuilderService $pages, $slug)
    {
        $locale = $this->resolveLocale($request->query('locale'));
        $payload = $pages->find((string) $slug, $locale);

        abort_unless($payload, 404);

        $response = response()->json($payload)
            ->header('Cache-Control', 'public, no-cache, must-revalidate')
            ->setEtag((string) $payload['version']);
        $response->isNotModified($request);

        return $response;
    }

    public function save(
        SavePageBuilderRequest $request,
        $id,
        PageBuilderService $builder
    ): JsonResponse {
        $locale = $this->resolveLocale($request->input('locale', $request->query('locale')));
        $syncMode = $this->resolveSyncMode($request->input('sync_mode', $request->query('sync_mode')));
        $pageId = (int) ($request->validated('page_id') ?? $id);

        $sections = $builder->save(
            $pageId,
            $locale,
            $request->validated('sections', []),
            $syncMode
        );

        return ApiResponse::success([
            'sections' => $sections->map(fn (PageBuilderContent $section) => $this->mapSection($section)),
        ], 'Page saved successfully.');
    }
}
