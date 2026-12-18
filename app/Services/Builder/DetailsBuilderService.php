<?php

namespace App\Services\Builder;

use App\Models\BuilderTemplate;
use App\Models\BuilderTemplateSection;
use App\Models\Language;
use App\Models\Scopes\ActiveThemeScope;
use App\Services\ContactForms\ContactFormDefinitionService;
use App\Services\Theme\ActiveTheme;
use App\Services\Theme\ThemeStyleService;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class DetailsBuilderService
{
    /** Entity row that stores the order and hidden shared sections of one entity. */
    private const LAYOUT_KEY = '__layout';

    public function __construct(
        private readonly ContactFormDefinitionService $contactForms,
        private readonly BuilderStructureSynchronizer $structures
    ) {}

    public function paginateTemplates(array $filters): LengthAwarePaginator
    {
        $search = trim((string) ($filters['search'] ?? ''));
        $module = trim((string) ($filters['module'] ?? ''));
        $status = trim((string) ($filters['status'] ?? ''));
        $kind = trim((string) ($filters['kind'] ?? 'all'));
        $locale = trim((string) ($filters['locale'] ?? defaultLang()));

        return BuilderTemplate::query()
            ->where('locale', $locale)
            ->when($search !== '', function ($query) use ($search): void {
                $query->where(function ($builder) use ($search): void {
                    $builder
                        ->where('name', 'like', "%{$search}%")
                        ->orWhere('module', 'like', "%{$search}%")
                        ->orWhere('context', 'like', "%{$search}%");
                });
            })
            ->when($module !== '', fn ($query) => $query->where('module', $module))
            ->when($status !== '', fn ($query) => $query->where('status', $status))
            ->when($kind === 'layout', fn ($query) => $query->where('context', 'site-footer'))
            ->when($kind === 'details', fn ($query) => $query->whereNotIn('context', ['site-header', 'site-footer']))
            ->withCount([
                'sections as template_sections_count' => fn ($query) => $query
                    ->where('scope_type', BuilderTemplateSection::SCOPE_TEMPLATE),
            ])
            ->orderBy('module')
            ->orderBy('name')
            ->paginate((int) ($filters['per_page'] ?? 15))
            ->withQueryString();
    }

    public function templateForLocale(BuilderTemplate $template, string $locale): BuilderTemplate
    {
        if ($template->locale === $locale && $template->theme === ActiveTheme::key()) {
            return $template;
        }

        $source = $this->sourceTemplateFor(
            $template->module,
            $template->context,
            $locale
        ) ?? $template;

        return $this->ensureTemplate(
            $template->module,
            $template->context,
            $locale,
            $template->name,
            sourceTemplate: $source
        );
    }

    public function templateByContext(string $context, string $locale): BuilderTemplate
    {
        $template = BuilderTemplate::query()
            ->where('context', $context)
            ->where('locale', $locale)
            ->first();

        if ($template) {
            return $template;
        }

        // The active theme has no template yet: start from the base theme's one (cloned on first use).
        $source = BuilderTemplate::query()
            ->withoutGlobalScope(ActiveThemeScope::class)
            ->where('context', $context)
            ->whereIn('theme', [ActiveTheme::key(), ActiveTheme::BASE])
            ->orderByRaw('CASE WHEN theme = ? THEN 0 ELSE 1 END', [ActiveTheme::key()])
            ->orderByRaw('CASE WHEN locale = ? THEN 0 ELSE 1 END', [defaultLang()])
            ->firstOrFail();

        return $this->templateForLocale($source, $locale);
    }

    public function ensureTemplate(
        string $module,
        string $context,
        string $locale,
        string $name,
        array $defaultSections = [],
        ?BuilderTemplate $sourceTemplate = null,
        ?string $theme = null
    ): BuilderTemplate {
        // Without a theme it is the active theme's template (the admin builder). Modules seed theirs into the base
        // theme, the fallback every theme can replace with its own design.
        $template = BuilderTemplate::withTrashed()
            ->when($theme !== null, fn ($query) => $query->withoutGlobalScope(ActiveThemeScope::class)->where('theme', $theme))
            ->firstOrCreate([
                'module' => $module,
                'context' => $context,
                'locale' => $locale,
            ], [
                ...($theme !== null ? ['theme' => $theme] : []),
            'name' => $name,
            'status' => 'active',
            'is_system' => true,
        ]);

        if ($template->trashed()) {
            $template->restore();
        }

        $template->forceFill(['name' => $name, 'status' => 'active'])->save();

        if (! $template->sections()->exists()) {
            if ($defaultSections !== []) {
                $this->storeInitialSections($template, $defaultSections);
            } else {
                $sourceTemplate ??= $this->sourceTemplateFor(
                    $module,
                    $context,
                    $locale
                );

                if ($sourceTemplate && $sourceTemplate->isNot($template)) {
                    $this->cloneTemplate($sourceTemplate, $template);
                }
            }
        }

        return $template;
    }

    public function editTemplate(BuilderTemplate $template): array
    {
        return $this->payload(
            $template->name,
            'template',
            $template->context,
            $this->editableRows($this->templateRows($template)),
            $template->updated_at?->toIso8601String()
        );
    }

    public function saveTemplate(
        BuilderTemplate $template,
        array $sections,
        ?int $userId,
        string $syncMode = 'structure_only'
    ): array {
        $this->saveTemplateRows($template, $sections, $userId);

        if ($syncMode === 'structure_only') {
            $this->syncTemplateStructure($template, $userId);
        }

        $template->forceFill(['published_at' => now(), 'updated_by' => $userId])->save();
        $this->rotatePublishedTemplateVersion($template->context);

        return $this->editTemplate($template->refresh());
    }

    public function invalidatePublishedTemplateCache(string $context): void
    {
        $this->rotatePublishedTemplateVersion($context);
    }

    public function publishedTemplateLayout(string $context, string $locale): array
    {
        $version = $this->publishedTemplateVersion($context);

        return $this->followBrandColor(Cache::remember(
            $this->publishedTemplateCacheKey($context, $locale, $version),
            now()->addHour(),
            function () use ($context, $locale, $version): array {
                [$template, $usedLocale] = $this->publishedTemplateFor(
                    $context,
                    $locale
                );

                if (! $template) {
                    return [
                        'context' => $context,
                        'locale' => $locale,
                        'used_locale' => $locale,
                        'version' => $version,
                        'sections' => [],
                    ];
                }

                $sections = $this->templateRows($template)
                    ->whereNotNull('published_data')
                    ->sortBy('published_sort_order')
                    ->map(fn (BuilderTemplateSection $row): array => $this->storable($row->published_data ?? []))
                    ->values()
                    ->all();

                return [
                    'context' => $context,
                    'locale' => $locale,
                    'used_locale' => $usedLocale,
                    'version' => $version,
                    'sections' => $this->contactForms->prepareSections(
                        $sections,
                        ['locale' => $usedLocale]
                    ),
                ];
            }
        ));
    }

    public function editEntity(
        BuilderTemplate $template,
        Model $entity,
        string $entityType,
        ?string $liveUrl = null
    ): array {
        $entityRows = $this->entityRows($template, $entityType, (int) $entity->getKey());
        $templateRows = $this->templateRows($template);
        $allRows = $templateRows->concat($entityRows);

        $payload = $this->payload(
            $this->entityLabel($entity),
            'entity',
            $template->context,
            $this->editableEntitySections($templateRows, $entityRows),
            $allRows->max('updated_at')?->toIso8601String(),
            $liveUrl
        );

        $payload['template_section_keys'] = $templateRows->sortBy('published_sort_order')->pluck('section_key')->all();

        return $payload;
    }

    /**
     * Saves one entity's layout as an overlay on the shared template: the template rows are never written here.
     * Shared sections the editor changed become entity rows with the same key (an override), sections removed from
     * the entity are recorded as hidden, and the order of the whole list is kept in a layout row.
     */
    public function saveEntity(
        BuilderTemplate $template,
        Model $entity,
        string $entityType,
        array $sections,
        ?int $userId,
        ?string $liveUrl = null,
        string $syncMode = 'structure_only',
        ?array $templateSectionKeys = null
    ): array {
        $entityId = (int) $entity->getKey();

        DB::transaction(function () use ($template, $entityType, $entityId, $sections, $userId, $templateSectionKeys): void {
            $templates = $this->templateRows($template)->keyBy('section_key');
            $existing = $this->entityRows($template, $entityType, $entityId)->keyBy('section_key');
            $order = [];
            $keep = [];

            foreach ($this->normalizeSections($sections) as $data) {
                $key = $this->sectionKey($data);
                $shared = ($data['_builder']['scope'] ?? null) === BuilderTemplateSection::SCOPE_TEMPLATE
                    && $templates->has($key);

                // A duplicated section carries its source's key: it becomes a new section of this entity.
                if (in_array($key, $order, true) || $key === self::LAYOUT_KEY) {
                    $key = (string) Str::uuid();
                    $shared = false;
                }

                $order[] = $key;
                $stored = $this->storable($data);

                if ($shared && (($data['_builder']['use_template'] ?? false) === true
                    || $this->sameSection($stored, (array) $templates->get($key)->published_data))) {
                    continue;
                }

                $keep[] = $this->saveEntityRow($template, $existing->get($key), $entityType, $entityId, $key, $stored, count($order) - 1, $userId)->id;
            }

            $knownKeys = $templateSectionKeys ?? $templates->keys()->all();
            $previousLayout = $existing->get(self::LAYOUT_KEY)?->published_data ?? [];
            $hidden = collect($knownKeys)->merge($previousLayout['hidden'] ?? [])
                ->intersect($templates->keys())->diff($order)->unique()->values()->all();
            $sharedOrder = array_values(array_intersect($order, $knownKeys));
            $expectedOrder = array_values(array_intersect($knownKeys, $sharedOrder));

            $keep[] = $this->saveEntityRow(
                $template,
                $existing->get(self::LAYOUT_KEY),
                $entityType,
                $entityId,
                self::LAYOUT_KEY,
                [
                    'order' => $order,
                    'hidden' => $hidden,
                    'template_order' => array_values(array_unique(array_merge($knownKeys, $previousLayout['template_order'] ?? []))),
                    'custom_order' => $sharedOrder !== $expectedOrder,
                ],
                0,
                $userId
            )->id;

            $this->deleteMissing($existing->values(), $keep);
        });

        if ($syncMode === 'structure_only') {
            $this->syncEntityLocales($template, $userId, $entityType, $entityId);
        }

        $this->rotatePublishedEntityVersion($template->context, $entityType, $entityId);

        return $this->editEntity($template->refresh(), $entity, $entityType, $liveUrl);
    }

    /** Drops every override of the entity so it follows the shared template again. */
    public function resetEntity(
        BuilderTemplate $template,
        Model $entity,
        string $entityType,
        ?string $liveUrl = null
    ): array {
        DB::transaction(fn () => $this->entityRows($template, $entityType, (int) $entity->getKey())
            ->each(fn (BuilderTemplateSection $row) => $row->forceDelete()));

        $this->rotatePublishedEntityVersion($template->context, $entityType, (int) $entity->getKey());

        return $this->editEntity($template->refresh(), $entity, $entityType, $liveUrl);
    }

    private function saveEntityRow(
        BuilderTemplate $template,
        ?BuilderTemplateSection $row,
        string $entityType,
        int $entityId,
        string $key,
        array $data,
        int $position,
        ?int $userId
    ): BuilderTemplateSection {
        $row ??= new BuilderTemplateSection([
            'builder_template_id' => $template->id,
            'scope_type' => BuilderTemplateSection::SCOPE_ENTITY,
            'entity_type' => $entityType,
            'entity_id' => $entityId,
            'section_key' => $key,
        ]);

        $row->forceFill([
            'published_data' => $data,
            'published_sort_order' => $position,
            'published_at' => now(),
            'updated_by' => $userId,
        ])->save();

        return $row;
    }

    /** Whether the editor left a shared section as the template defines it (builder bookkeeping ignored). */
    private function sameSection(array $edited, array $shared): bool
    {
        $normalize = function (array $section): string {
            unset($section['_builder'], $section['sort_order']);

            return json_encode($this->sortKeys($section));
        };

        return $normalize($edited) === $normalize($shared);
    }

    private function sortKeys(array $value): array
    {
        foreach ($value as $key => $item) {
            if (is_array($item)) {
                $value[$key] = $this->sortKeys($item);
            }
        }

        if (! array_is_list($value)) {
            ksort($value);
        }

        return $value;
    }

    /**
     * The entity's sections in display order: shared template sections (own override when there is one, minus the
     * hidden ones) plus the entity's own sections.
     *
     * @return array<int, array{key: string, row: BuilderTemplateSection, shared: bool, overridden: bool}>
     */
    private function composeEntitySections(Collection $templateRows, Collection $entityRows): array
    {
        $templates = $templateRows->whereNotNull('published_data')->sortBy('published_sort_order')->keyBy('section_key');
        $content = $entityRows->where('section_key', '!=', self::LAYOUT_KEY)->whereNotNull('published_data')->keyBy('section_key');
        $layoutRow = $entityRows->firstWhere('section_key', self::LAYOUT_KEY);

        if ($layoutRow) {
            $layout = $layoutRow->published_data ?? [];
            // An override of a removed shared section must not turn into an own section.
            $removed = array_diff($layout['template_order'] ?? [], $templates->keys()->all());
            $content = $content->filter(fn (BuilderTemplateSection $row): bool => ! in_array($row->section_key, $removed, true));
            $keys = array_values(array_filter(
                (array) ($layout['order'] ?? []),
                fn ($key): bool => is_string($key) && ($templates->has($key) || $content->has($key))
            ));
            $keys = array_values(array_unique($keys));
            $hidden = (array) ($layout['hidden'] ?? []);

            if (($layout['custom_order'] ?? true) === false) {
                $savedOrder = $keys;
                $keys = $templates->keys()->diff($hidden)->values()->all();
                $previous = null;

                foreach ($savedOrder as $key) {
                    if (! $templates->has($key) && $content->has($key)) {
                        $index = $previous !== null ? array_search($previous, $keys, true) : false;
                        array_splice($keys, $index === false ? 0 : $index + 1, 0, [$key]);
                    }
                    if (in_array($key, $keys, true)) {
                        $previous = $key;
                    }
                }
            }
            $previous = null;

            // Shared sections added to the template after this entity was saved keep their template position.
            foreach ($templates->keys() as $key) {
                if (! in_array($key, $keys, true) && ! in_array($key, $hidden, true)) {
                    $index = $previous !== null ? array_search($previous, $keys, true) : false;
                    array_splice($keys, $index === false ? 0 : $index + 1, 0, [$key]);
                }

                if (in_array($key, $keys, true)) {
                    $previous = $key;
                }
            }

            $keys = array_values(array_filter($keys, fn ($key): bool => ! in_array($key, $hidden, true)));
        } else {
            // Rows saved before layouts existed: own sections sit at their stored position among the shared ones.
            $keys = collect($this->insertEntitySections(
                $templates->keys()->map(fn ($key): array => ['data' => $key])->all(),
                $content->reject(fn ($row, $key): bool => $templates->has($key))
                    ->map(fn ($row, $key): array => ['position' => (int) $row->published_sort_order, 'data' => $key])
                    ->values()
                    ->all()
            ))->pluck('data')->all();
        }

        return collect($keys)->map(function (string $key) use ($templates, $content): array {
            $shared = $templates->has($key);

            return [
                'key' => $key,
                'row' => $content->get($key) ?? $templates->get($key),
                'shared' => $shared,
                'overridden' => $shared && $content->has($key),
            ];
        })->all();
    }

    private function syncEntityLocales(BuilderTemplate $source, ?int $userId, string $entityType, int $entityId): void
    {
        $sourceRows = $this->entityRows($source, $entityType, $entityId);
        $isLayout = fn (BuilderTemplateSection $row): bool => $row->section_key === self::LAYOUT_KEY;

        foreach ($this->siblingLocales($source) as $targetLocale) {
            $target = $this->ensureTemplate(
                $source->module,
                $source->context,
                $targetLocale,
                $source->name,
                sourceTemplate: $this->sourceTemplateFor($source->module, $source->context, $targetLocale) ?? $source
            );
            $targetRows = $this->entityRows($target, $entityType, $entityId);

            $this->syncScopedRows(
                $sourceRows->reject($isLayout),
                $targetRows->reject($isLayout),
                $target,
                BuilderTemplateSection::SCOPE_ENTITY,
                $userId,
                $entityType,
                $entityId
            );

            $layout = $sourceRows->first($isLayout);
            $targetLayout = $targetRows->first($isLayout);

            if ($layout) {
                $this->saveEntityRow($target, $targetLayout, $entityType, $entityId, self::LAYOUT_KEY, (array) $layout->published_data, 0, $userId);
            } elseif ($targetLayout) {
                $targetLayout->forceDelete();
            }
        }
    }

    public function publishedLayout(
        string $module,
        string $context,
        string $entityType,
        int $entityId,
        string $locale
    ): array {
        $version = $this->publishedTemplateVersion($context);
        $entityVersion = Cache::rememberForever(
            $this->publishedEntityVersionKey($context, $entityType, $entityId),
            fn (): string => '1'
        );
        $cacheKey = 'builder_layout:published:'.sha1(implode('|', [
            $module,
            $context,
            $entityType,
            (string) $entityId,
            $locale,
            ActiveTheme::key(),
            $version,
            $entityVersion,
        ]));

        return $this->followBrandColor(Cache::remember(
            $cacheKey,
            now()->addHour(),
            fn (): array => $this->buildPublishedLayout(
                $module,
                $context,
                $entityType,
                $entityId,
                $locale
            )
        ));
    }

    /** A published layout's sections in the theme's own color follow the admin's Primary (the cache stays as stored). */
    private function followBrandColor(array $layout): array
    {
        if (isset($layout['sections']) && is_array($layout['sections'])) {
            $layout['sections'] = app(ThemeStyleService::class)->recolorBuilderContent(
                $layout['sections'],
                (array) site_settings('theme_settings', [], null, true),
            );
        }

        return $layout;
    }

    private function buildPublishedLayout(
        string $module,
        string $context,
        string $entityType,
        int $entityId,
        string $locale
    ): array {
        [$template, $usedLocale] = $this->publishedTemplateFor(
            $context,
            $locale,
            $module
        );

        if (! $template) {
            return [
                'context' => $context,
                'locale' => $locale,
                'used_locale' => $locale,
                'template_sections' => [],
                'entity_sections' => [],
                'sections' => [],
            ];
        }

        $templateRows = $this->templateRows($template)
            ->whereNotNull('published_data');
        $entityRows = $this->entityRows($template, $entityType, $entityId)
            ->whereNotNull('published_data');

        $toData = fn (BuilderTemplateSection $row): array => $this->storable($row->published_data ?? []);
        $prepare = fn (array $sections): array => $this->contactForms->prepareSections($sections, ['locale' => $usedLocale]);
        $composed = collect($this->composeEntitySections($templateRows, $entityRows));

        return [
            'context' => $context,
            'locale' => $locale,
            'used_locale' => $usedLocale,
            'template_sections' => $prepare(
                $templateRows->sortBy('published_sort_order')->map($toData)->values()->all()
            ),
            'entity_sections' => $prepare(
                $composed->reject(fn (array $item): bool => $item['shared'] && ! $item['overridden'])
                    ->map(fn (array $item): array => $toData($item['row']))
                    ->values()
                    ->all()
            ),
            'sections' => $prepare(
                $composed->map(fn (array $item): array => $toData($item['row']))->values()->all()
            ),
        ];
    }

    private function sourceTemplateFor(
        string $module,
        string $context,
        string $targetLocale
    ): ?BuilderTemplate {
        return BuilderTemplate::query()
            ->where('module', $module)
            ->where('context', $context)
            ->where('locale', '!=', $targetLocale)
            ->orderByRaw('CASE WHEN locale = ? THEN 0 ELSE 1 END', [defaultLang()])
            ->first();
    }

    private function cloneTemplate(
        BuilderTemplate $source,
        BuilderTemplate $target
    ): void {
        DB::transaction(function () use ($source, $target): void {
            foreach ($source->sections()->get() as $row) {
                $data = $row->published_data;
                if ($data === null) {
                    continue;
                }

                $target->sections()->create([
                    'scope_type' => $row->scope_type,
                    'entity_type' => $row->entity_type,
                    'entity_id' => $row->entity_id,
                    'section_key' => $row->section_key,
                    'published_data' => $data,
                    'published_sort_order' => $row->published_sort_order,
                    'published_at' => now(),
                    'updated_by' => $row->updated_by,
                ]);
            }
        });
    }

    private function syncTemplateStructure(
        BuilderTemplate $source,
        ?int $userId,
        ?string $entityType = null,
        ?int $entityId = null
    ): void {
        foreach ($this->siblingLocales($source) as $targetLocale) {
            $cloneSource = $this->sourceTemplateFor(
                $source->module,
                $source->context,
                $targetLocale
            ) ?? $source;
            $target = $this->ensureTemplate(
                $source->module,
                $source->context,
                $targetLocale,
                $source->name,
                sourceTemplate: $cloneSource
            );

            $this->syncScopedRows(
                $this->templateRows($source),
                $this->templateRows($target),
                $target,
                BuilderTemplateSection::SCOPE_TEMPLATE,
                $userId
            );

            if ($entityType !== null && $entityId !== null) {
                $this->syncScopedRows(
                    $this->entityRows($source, $entityType, $entityId),
                    $this->entityRows($target, $entityType, $entityId),
                    $target,
                    BuilderTemplateSection::SCOPE_ENTITY,
                    $userId,
                    $entityType,
                    $entityId
                );
            }
        }
    }

    private function siblingLocales(BuilderTemplate $source): array
    {
        return BuilderTemplate::query()
            ->where('module', $source->module)
            ->where('context', $source->context)
            ->pluck('locale')
            ->merge(
                Language::query()
                    ->where('status', true)
                    ->pluck('code')
            )
            ->push(defaultLang())
            ->filter(fn ($locale): bool => is_string($locale)
                && $locale !== ''
                && $locale !== $source->locale)
            ->unique()
            ->values()
            ->all();
    }

    private function syncScopedRows(
        Collection $sourceRows,
        Collection $targetRows,
        BuilderTemplate $targetTemplate,
        string $scope,
        ?int $userId,
        ?string $entityType = null,
        ?int $entityId = null
    ): void {
        DB::transaction(function () use (
            $sourceRows,
            $targetRows,
            $targetTemplate,
            $scope,
            $userId,
            $entityType,
            $entityId
        ): void {
            $targetsByKey = $targetRows->keyBy('section_key');
            $seen = [];

            foreach ($sourceRows->sortBy('published_sort_order') as $sourceRow) {
                $sourceData = $sourceRow->published_data;
                if ($sourceData === null) {
                    continue;
                }

                $targetRow = $targetsByKey->get($sourceRow->section_key)
                    ?? new BuilderTemplateSection([
                        'builder_template_id' => $targetTemplate->id,
                        'scope_type' => $scope,
                        'entity_type' => $entityType,
                        'entity_id' => $entityId,
                        'section_key' => $sourceRow->section_key,
                    ]);
                $targetData = $targetRow->published_data ?? [];

                $targetRow->forceFill([
                    'published_data' => $this->structures->section($sourceData, $targetData),
                    'published_sort_order' => $sourceRow->published_sort_order,
                    'published_at' => now(),
                    'updated_by' => $userId,
                ])->save();
                $seen[] = $targetRow->id;
            }

            $this->deleteMissing($targetRows, $seen);
        });
    }

    private function publishedTemplateFor(
        string $context,
        string $locale,
        ?string $module = null
    ): array {
        $fallback = defaultLang();
        $locales = array_values(array_unique([$locale, $fallback]));

        // The active theme's template wins; the base theme's one is the fallback.
        $template = BuilderTemplate::query()
            ->withoutGlobalScope(ActiveThemeScope::class)
            ->where('context', $context)
            ->when($module !== null, fn ($query) => $query->where('module', $module))
            ->where('status', 'active')
            ->whereIn('theme', [ActiveTheme::key(), ActiveTheme::BASE])
            ->whereIn('locale', $locales)
            ->whereHas('sections', fn ($query) => $query->whereNotNull('published_data'))
            ->orderByRaw('CASE WHEN theme = ? THEN 0 ELSE 1 END', [ActiveTheme::key()])
            ->orderByRaw('CASE WHEN locale = ? THEN 0 ELSE 1 END', [$locale])
            ->first();

        return [$template, $template?->locale ?? $locale];
    }

    private function saveTemplateRows(
        BuilderTemplate $template,
        array $sections,
        ?int $userId
    ): void {
        DB::transaction(function () use ($template, $sections, $userId): void {
            $seen = [];
            foreach ($this->normalizeSections($sections) as $order => $data) {
                $row = $this->findTemplateRow($template, $data) ?? new BuilderTemplateSection([
                    'builder_template_id' => $template->id,
                    'scope_type' => BuilderTemplateSection::SCOPE_TEMPLATE,
                    'section_key' => $this->sectionKey($data),
                ]);
                $row->forceFill([
                    'published_data' => $this->storable($data),
                    'published_sort_order' => $order,
                    'published_at' => now(),
                    'updated_by' => $userId,
                ])->save();
                $seen[] = $row->id;
            }
            $this->deleteMissing($this->templateRows($template), $seen);
        });
    }

    private function deleteMissing(Collection $rows, array $seen): void
    {
        foreach ($rows->whereNotIn('id', $seen) as $row) {
            $row->forceDelete();
        }
    }

    private function editableRows(Collection $rows): array
    {
        return $rows
            ->whereNotNull('published_data')
            ->sortBy('published_sort_order')
            ->map(function ($row): array {
                $data = $row->published_data;
                $data ??= [];
                $isTemplateRow = $row->scope_type === BuilderTemplateSection::SCOPE_TEMPLATE;
                $data['_builder'] = [
                    'section_id' => $row->id,
                    'section_key' => $row->section_key,
                    'scope' => $row->scope_type,
                    'origin_label' => $isTemplateRow ? 'Shared globally' : 'This package',
                    'read_only' => false,
                ];

                return $data;
            })->values()->all();
    }

    private function editableEntitySections(Collection $templateRows, Collection $entityRows): array
    {
        $templates = $templateRows->keyBy('section_key');

        return collect($this->composeEntitySections($templateRows, $entityRows))
            ->map(function (array $item) use ($templates): array {
                $data = $item['row']->published_data ?? [];
                $data['_builder'] = [
                    'section_id' => $item['row']->id,
                    'section_key' => $item['key'],
                    'scope' => $item['shared'] ? BuilderTemplateSection::SCOPE_TEMPLATE : BuilderTemplateSection::SCOPE_ENTITY,
                    'origin_label' => match (true) {
                        $item['overridden'] => 'Customized for this package',
                        $item['shared'] => 'Shared · changes here apply to this package only',
                        default => 'This package',
                    },
                    'overridden' => $item['overridden'],
                    'entity_only' => true,
                    'template_section' => $item['shared'] ? $templates->get($item['key'])->published_data : null,
                    'read_only' => false,
                ];

                return $data;
            })
            ->values()
            ->all();
    }

    /**
     * Insert package-only sections at their saved positions without changing
     * the relative order of shared template sections.
     */
    private function insertEntitySections(array $templateSections, array $entitySections): array
    {
        $sections = array_values($templateSections);

        foreach ($entitySections as $entitySection) {
            $position = max(0, min((int) ($entitySection['position'] ?? count($sections)), count($sections)));
            array_splice($sections, $position, 0, [[
                'data' => $entitySection['data'] ?? [],
            ]]);
        }

        return $sections;
    }

    private function templateRows(BuilderTemplate $template): Collection
    {
        return $template->sections()->where('scope_type', BuilderTemplateSection::SCOPE_TEMPLATE)->get();
    }

    private function entityRows(BuilderTemplate $template, string $type, int $id): Collection
    {
        return $template->sections()->where('scope_type', BuilderTemplateSection::SCOPE_ENTITY)
            ->where('entity_type', $type)->where('entity_id', $id)->get();
    }

    private function findTemplateRow(
        BuilderTemplate $template,
        array $data
    ): ?BuilderTemplateSection {
        $id = (int) ($data['_builder']['section_id'] ?? 0);

        return $id > 0
            ? $template->sections()
                ->whereKey($id)
                ->where('scope_type', BuilderTemplateSection::SCOPE_TEMPLATE)
                ->first()
            : null;
    }

    private function findEntityContentRow(
        BuilderTemplate $template,
        array $data,
        string $entityType,
        int $entityId
    ): ?BuilderTemplateSection {
        $id = (int) ($data['_builder']['section_id'] ?? 0);

        if ($id <= 0) {
            return null;
        }

        return $template->sections()
            ->whereKey($id)
            ->where('scope_type', BuilderTemplateSection::SCOPE_ENTITY)
            ->where('entity_type', $entityType)
            ->where('entity_id', $entityId)
            ->first();
    }

    private function storeInitialSections(BuilderTemplate $template, array $sections): void
    {
        foreach ($this->normalizeSections($sections) as $order => $data) {
            $template->sections()->create([
                'scope_type' => BuilderTemplateSection::SCOPE_TEMPLATE,
                'section_key' => $this->sectionKey($data),
                'published_data' => $this->storable($data),
                'published_sort_order' => $order,
            ]);
        }
    }

    private function normalizeSections(array $sections): array
    {
        return collect($sections)->filter(
            fn ($section): bool => is_array($section)
        )->values()->map(function ($section, $index) {
            $section['sort_order'] = $index;

            return $section;
        })->all();
    }

    private function publishedTemplateCacheKey(string $context, string $locale, ?string $version = null): string
    {
        $version ??= $this->publishedTemplateVersion($context);

        return 'builder_template:published:'.ActiveTheme::key().":{$context}:{$version}:{$locale}";
    }

    private function publishedTemplateVersion(string $context): string
    {
        $version = (string) Cache::rememberForever(
            "builder_template:published:version:{$context}",
            fn (): string => '1'
        );
        // Public responses are versioned by this, so a new Primary color reaches browsers that cached the layout.
        $primary = (string) (((array) site_settings('theme_settings', [], null, true))['primary_color'] ?? '');

        return $primary === '' ? $version : "{$version}.".strtolower(ltrim($primary, '#'));
    }

    private function rotatePublishedTemplateVersion(string $context): void
    {
        Cache::forever(
            "builder_template:published:version:{$context}",
            (string) Str::uuid()
        );
    }

    private function publishedEntityVersionKey(string $context, string $entityType, int $entityId): string
    {
        return 'builder_layout:version:'.sha1($context.'|'.$entityType.'|'.$entityId);
    }

    private function rotatePublishedEntityVersion(string $context, string $entityType, int $entityId): void
    {
        Cache::forever($this->publishedEntityVersionKey($context, $entityType, $entityId), (string) Str::uuid());
    }

    private function storable(array $section): array
    {
        unset($section['_builder']);

        return $section;
    }

    private function sectionKey(array $section): string
    {
        return Str::limit((string) ($section['_builder']['section_key'] ?? $section['id'] ?? Str::uuid()), 100, '');
    }

    private function payload(
        string $name,
        string $source,
        string $context,
        array $sections,
        ?string $savedAt,
        ?string $liveUrl = null
    ): array {
        $page = ['id' => $source, 'name' => $name, 'slug' => null, 'live_url' => $liveUrl, 'builder_context' => $context, 'source_type' => $source];

        return ['page' => $page, 'pages' => [$page], 'sections' => $sections, 'saved_at' => $savedAt];
    }

    private function entityLabel(Model $entity): string
    {
        return (string) ($entity->getAttribute('title') ?? $entity->getAttribute('name') ?? class_basename($entity).' #'.$entity->getKey());
    }
}
