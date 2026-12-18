<?php

namespace App\Http\Controllers\Api\V1;

use App\Exports\TranslationsExport;
use App\Http\Controllers\Controller;
use App\Http\Requests\Admin\TranslationExportRequest;
use App\Http\Requests\Admin\TranslationImportRequest;
use App\Imports\TranslationsImport;
use App\Jobs\AutoTranslateLanguageTranslations;
use App\Models\Language;
use App\Models\Translation;
use App\Services\CacheManagementService;
use App\Services\MachineTranslationService;
use App\Services\Queue\QueueAvailabilityService;
use App\Services\Queue\QueueDispatchService;
use App\Services\SiteSettingService;
use Illuminate\Contracts\Cache\LockTimeoutException;
use Illuminate\Http\Request;
use Illuminate\Support\Arr;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Maatwebsite\Excel\Excel as ExcelFormat;
use Maatwebsite\Excel\Facades\Excel;

class TranslationController extends Controller
{
    private const GROUP_BACKEND = 'backend';

    private const GROUP_FRONTEND = 'frontend';

    private const GROUP_SHARED = 'shared';

    public function frontendTranslations(Request $request, $locale = null)
    {
        $selectedLocale = $locale ?: $request->query('locale') ?: app()->getLocale();
        $group = $this->translationGroup($request, self::GROUP_FRONTEND);
        $prefix = $this->translationPrefix($request);

        $translations = $this->getCachedTranslationMap($selectedLocale, $group, $prefix);

        return response()->json([
            'locale' => $selectedLocale,
            'group' => $group,
            'prefix' => $prefix,
            'translations' => $translations,
        ]);
    }

    public function translationMap(Request $request, $locale = null)
    {
        $selectedLocale = $locale ?: $request->query('locale') ?: defaultLang();
        $group = $this->translationGroup($request, self::GROUP_BACKEND);
        $prefix = $this->translationPrefix($request);

        $translations = $this->getCachedTranslationMap($selectedLocale, $group, $prefix);

        return response()->json([
            'locale' => $selectedLocale,
            'group' => $group,
            'prefix' => $prefix,
            'translations' => $translations,
        ]);
    }

    public function guestBackendTranslations(Request $request, $locale = null)
    {
        $selectedLocale = strtolower(trim((string) ($locale ?: $request->query('locale') ?: defaultLang())));

        $isActiveLocale = Language::query()
            ->where('status', 1)
            ->where('code', $selectedLocale)
            ->exists();

        if (! $isActiveLocale) {
            return response()->json([
                'message' => 'Language not found.',
            ], 404);
        }

        $prefix = $this->translationPrefix($request);
        $translations = $this->getCachedTranslationMap($selectedLocale, self::GROUP_BACKEND, $prefix);

        return response()->json([
            'locale' => $selectedLocale,
            'group' => self::GROUP_BACKEND,
            'prefix' => $prefix,
            'translations' => $translations,
        ]);
    }

    public function resolve(Request $request)
    {
        $validated = $request->validate([
            'locale' => 'nullable|string|max:10',
            'group' => ['nullable', 'string', Rule::in($this->supportedTranslationGroups())],
            'key' => 'required|string|max:255',
            'value' => 'nullable|string',
        ]);

        $locale = $validated['locale'] ?? defaultLang();
        $group = $this->normalizeTranslationGroup($validated['group'] ?? self::GROUP_SHARED);

        return $this->resolveTranslationKey($locale, $group, $validated['key'], $validated['value'] ?? null);
    }

    public function frontendResolve(Request $request)
    {
        $validated = $request->validate([
            'locale' => 'nullable|string|max:10',
            'key' => 'required|string|max:255',
            'value' => 'nullable|string',
        ]);

        $locale = strtolower(trim((string) ($validated['locale'] ?? app()->getLocale() ?? 'en')));

        $isActiveLocale = Language::query()
            ->where('status', 1)
            ->where('code', $locale)
            ->exists();

        if (! $isActiveLocale) {
            return response()->json([
                'message' => 'Language not found.',
            ], 404);
        }

        return $this->resolveTranslationKey($locale, self::GROUP_FRONTEND, $validated['key'], $validated['value'] ?? null);
    }

    public function guestBackendResolve(Request $request)
    {
        $validated = $request->validate([
            'locale' => 'nullable|string|max:10',
            'key' => 'required|string|max:255',
            'value' => 'nullable|string',
        ]);

        $locale = strtolower(trim((string) ($validated['locale'] ?? defaultLang() ?? 'en')));

        $isActiveLocale = Language::query()
            ->where('status', 1)
            ->where('code', $locale)
            ->exists();

        if (! $isActiveLocale) {
            return response()->json([
                'message' => 'Language not found.',
            ], 404);
        }

        return $this->resolveTranslationKey($locale, self::GROUP_BACKEND, $validated['key'], $validated['value'] ?? null);
    }

    public function show(Request $request, $locale = null)
    {
        $perPage = max(1, min((int) $request->integer('per_page', 25), 1000));
        $search = trim((string) $request->input('key', $request->input('search', '')));
        $type = $request->input('type');
        $groupFilter = $request->input('group', 'all');
        $selectedGroup = in_array($groupFilter, $this->supportedTranslationGroups(), true) ? $groupFilter : null;
        $localeParam = filled($locale) && $locale !== 'null' ? $locale : null;

        $selectedLanguage = $localeParam
            ? Language::query()
                ->select('id', 'label', 'code', 'status', 'is_default')
                ->where('code', $localeParam)
                ->first()
            : null;

        if ($localeParam && ! $selectedLanguage) {
            return response()->json(['message' => 'Language not found.'], 404);
        }

        $activeLanguages = Language::query()
            ->select('id', 'label', 'code', 'status', 'is_default')
            ->where('status', 1)
            ->orderBy('id')
            ->get();

        $defaultLanguage = $activeLanguages->firstWhere('is_default', true) ?? $activeLanguages->first();

        $languages = $selectedLanguage ? collect([$selectedLanguage]) : $activeLanguages;
        $selectedLocale = $selectedLanguage?->code;
        $languageCodes = $languages->pluck('code')->filter()->values()->all();
        $searchLocales = $selectedLocale
            ? array_values(array_unique(array_filter([
                $selectedLocale,
                $this->preferredAutoTranslateSource(null),
            ])))
            : [];

        $keyQuery = Translation::query()
            ->select('group', 'key')
            ->when($selectedGroup, fn ($query) => $query->where('group', $selectedGroup))
            ->groupBy('group', 'key')
            ->orderBy('group')
            ->orderBy('key');

        if ($search !== '') {
            $searchValue = '%'.addcslashes($search, '%_\\').'%';
            $searchLength = Str::length($search);

            $keyQuery->where(function ($query) use ($searchValue, $selectedLocale, $searchLocales, $searchLength) {
                $query->where('key', 'like', $searchValue)
                    ->when($searchLength >= 2, function ($query) use ($searchValue, $selectedLocale, $searchLocales) {
                        $query->orWhereExists(function ($matchedQuery) use ($searchValue, $selectedLocale, $searchLocales) {
                            $matchedQuery->select(DB::raw(1))
                                ->from('translations as matched_translations')
                                ->whereColumn('matched_translations.group', 'translations.group')
                                ->whereColumn('matched_translations.key', 'translations.key')
                                ->where('matched_translations.value', 'like', $searchValue)
                                ->when($selectedLocale, function ($query) use ($searchLocales, $selectedLocale) {
                                    $locales = count($searchLocales) > 0 ? $searchLocales : [$selectedLocale];
                                    $query->whereIn('matched_translations.locale', $locales);
                                });
                        });
                    });
            });
        }

        if (in_array($type, ['translated', 'not_translated'], true) && count($languageCodes) > 0) {
            if ($selectedLocale) {
                $existsCallback = function ($query) use ($selectedLocale) {
                    $query->select(DB::raw(1))
                        ->from('translations as translated_translations')
                        ->whereColumn('translated_translations.group', 'translations.group')
                        ->whereColumn('translated_translations.key', 'translations.key')
                        ->where('translated_translations.locale', $selectedLocale)
                        ->whereNotNull('translated_translations.value')
                        ->where('translated_translations.value', '!=', '');
                };

                $type === 'translated'
                    ? $keyQuery->whereExists($existsCallback)
                    : $keyQuery->whereNotExists($existsCallback);
            } else {
                $placeholders = implode(',', array_fill(0, count($languageCodes), '?'));
                $translatedCount = "COUNT(DISTINCT CASE WHEN locale IN ({$placeholders}) AND value IS NOT NULL AND value != '' THEN locale END)";
                $operator = $type === 'translated' ? '=' : '<';

                $keyQuery->havingRaw(
                    "{$translatedCount} {$operator} ?",
                    array_merge($languageCodes, [count($languageCodes)])
                );
            }
        }

        $paginatedKeys = $keyQuery->paginate($perPage);
        $keyRows = $paginatedKeys->getCollection();
        $translationPairs = $keyRows
            ->map(fn ($row) => [
                'group' => $row->group ?: self::GROUP_SHARED,
                'key' => $row->key,
            ])
            ->values()
            ->all();

        $translationQuery = Translation::query()
            ->select(
                'translations.id',
                'translations.group',
                'translations.key',
                'translations.locale',
                'translations.value'
            )
            ->when($selectedLocale, function ($query) use ($selectedLocale) {
                $query->where('translations.locale', $selectedLocale);
            })
            ->when(! $selectedLocale && count($languageCodes) > 0, function ($query) use ($languageCodes) {
                $query->whereIn('translations.locale', $languageCodes);
            })
            ->orderBy('translations.group')
            ->orderBy('translations.key');

        $this->applyTranslationPairJoin($translationQuery, $translationPairs);

        $translations = $translationQuery
            ->get()
            ->groupBy(fn ($item) => $this->translationIdentity($item->group, $item->key))
            ->map(function ($items) {

                $values = [];

                foreach ($items as $item) {
                    $values[$item->locale] = [
                        'id' => $item->id,
                        'value' => $item->value,
                    ];
                }

                return [
                    'group' => $items->first()->group ?: self::GROUP_SHARED,
                    'key' => $items->first()->key,
                    'values' => $values,
                ];
            })
            ->values();

        $translationsByKey = $translations->keyBy(fn ($item) => $this->translationIdentity($item['group'] ?? self::GROUP_SHARED, $item['key']));
        $paginatedTranslations = $keyRows->map(function ($row) use ($translationsByKey) {
            $group = $row->group ?: self::GROUP_SHARED;
            $key = $row->key;

            return $translationsByKey->get($this->translationIdentity($group, $key), [
                'group' => $group,
                'key' => $key,
                'values' => [],
            ]);
        })->values();

        return response()->json([
            'translations' => $paginatedTranslations,
            'languages' => $languages,
            'activeLanguages' => $activeLanguages,
            'defaultLanguage' => $defaultLanguage,
            'selectedLanguage' => $selectedLanguage,
            'pagination' => [
                'current_page' => $paginatedKeys->currentPage(),
                'per_page' => $paginatedKeys->perPage(),
                'total' => $paginatedKeys->total(),
                'last_page' => $paginatedKeys->lastPage(),
            ],
        ]);
    }

    public function store(Request $request)
    {
        $validated = $request->validate([
            'key' => 'required|string|max:255',
            'group' => ['nullable', 'string', Rule::in($this->supportedTranslationGroups())],
            'locale' => 'nullable|string|max:10',
            'value' => 'nullable|string',
            'values' => 'nullable|array',
            'values.*' => 'nullable|string',
        ]);

        $key = trim($validated['key']);
        $group = $this->normalizeTranslationGroup($validated['group'] ?? self::GROUP_SHARED);

        if (isset($validated['values']) && is_array($validated['values'])) {
            $activeLanguageCodes = Language::query()
                ->where('status', 1)
                ->whereIn('code', array_keys($validated['values']))
                ->pluck('code')
                ->all();

            $translations = DB::transaction(function () use ($activeLanguageCodes, $validated, $group, $key) {
                return collect($activeLanguageCodes)->map(function ($locale) use ($validated, $group, $key) {
                    return Translation::updateOrCreate(
                        ['locale' => $locale, 'group' => $group, 'key' => $key],
                        ['value' => $validated['values'][$locale] ?? '']
                    );
                })->values();
            });

            $this->forgetTranslationCaches($translations->pluck('locale')->all(), $group);

            return response()->json([
                'success' => true,
                'translations' => $translations,
            ]);
        }

        $locale = $validated['locale'] ?? defaultLang();
        $translation = Translation::updateOrCreate(
            ['locale' => $locale, 'group' => $group, 'key' => $key],
            ['value' => $validated['value'] ?? '']
        );
        $this->putCachedTranslationValue($locale, $group, $translation->key, $translation->value);

        return response()->json($translation);
    }

    public function update(Request $request, $id)
    {
        $validated = $request->validate([
            'value' => 'nullable|string',
        ]);

        $translation = Translation::findOrFail($id);
        $translation->update(['value' => $validated['value'] ?? '']);
        $this->putCachedTranslationValue(
            $translation->locale,
            $translation->group ?: self::GROUP_SHARED,
            $translation->key,
            $translation->value
        );

        return response()->json($translation);
    }

    public function destroy(Request $request, $key)
    {
        $group = $this->translationGroup($request, self::GROUP_SHARED);

        $locales = Translation::query()
            ->where('key', $key)
            ->where('group', $group)
            ->pluck('locale')
            ->unique()
            ->values()
            ->all();

        Translation::where('key', $key)->where('group', $group)->delete();
        $this->forgetTranslationCaches($locales, $group);

        return response()->json(['success' => true]);
    }

    public function exportAll(TranslationExportRequest $request, $locale = null)
    {
        $localeParam = filled($locale) && $locale !== 'null' ? $locale : null;
        $requestedLanguageCodes = collect($request->validated('languages', []))
            ->map(fn ($code) => trim((string) $code))
            ->filter()
            ->unique()
            ->values()
            ->all();
        $type = $request->input('type');
        $format = strtolower((string) $request->input('format', 'xlsx'));
        $format = in_array($format, ['xlsx', 'csv'], true) ? $format : 'xlsx';
        $type = in_array($type, ['translated', 'not_translated'], true) ? $type : null;
        $selectedLanguage = $localeParam
            ? Language::query()
                ->select('id', 'label', 'code', 'status')
                ->where('code', $localeParam)
                ->first()
            : null;

        if ($localeParam && ! $selectedLanguage) {
            return response()->json(['message' => 'Language not found.'], 404);
        }

        $languages = count($requestedLanguageCodes) > 0
            ? Language::query()
                ->select('id', 'label', 'code', 'status')
                ->where('status', 1)
                ->whereIn('code', $requestedLanguageCodes)
                ->orderBy('id')
                ->get()
            : ($selectedLanguage
                ? collect([$selectedLanguage])
                : Language::query()
                    ->select('id', 'label', 'code', 'status')
                    ->where('status', 1)
                    ->orderBy('id')
                    ->get());

        $languageCodes = $languages->pluck('code')->filter()->values()->all();
        $singleLocale = count($requestedLanguageCodes) > 0 ? null : $localeParam;
        $keyQuery = Translation::query()
            ->select('key')
            ->groupBy('key')
            ->orderBy('key');

        if (in_array($type, ['translated', 'not_translated'], true) && count($languageCodes) > 0) {
            if ($singleLocale) {
                $existsCallback = function ($query) use ($singleLocale) {
                    $query->select(DB::raw(1))
                        ->from('translations as translated_translations')
                        ->whereColumn('translated_translations.key', 'translations.key')
                        ->where('translated_translations.locale', $singleLocale)
                        ->whereNotNull('translated_translations.value')
                        ->where('translated_translations.value', '!=', '');
                };

                $type === 'translated'
                    ? $keyQuery->whereExists($existsCallback)
                    : $keyQuery->whereNotExists($existsCallback);
            } else {
                $placeholders = implode(',', array_fill(0, count($languageCodes), '?'));
                $translatedCount = "COUNT(DISTINCT CASE WHEN locale IN ({$placeholders}) AND value IS NOT NULL AND value != '' THEN locale END)";
                $operator = $type === 'translated' ? '=' : '<';

                $keyQuery->havingRaw(
                    "{$translatedCount} {$operator} ?",
                    array_merge($languageCodes, [count($languageCodes)])
                );
            }
        }

        $typePrefix = $type ?: 'all_text';
        $languagePrefix = count($languageCodes) === 1 ? $languageCodes[0] : null;
        $filePrefix = $languagePrefix
            ? "{$languagePrefix}_{$typePrefix}_translations"
            : "{$typePrefix}_translations";
        $fileName = "{$filePrefix}_".now()->format('Y-m-d').".{$format}";

        if ($format === 'xlsx') {
            return Excel::download(
                new TranslationsExport($singleLocale, $type, $languageCodes),
                $fileName,
                ExcelFormat::XLSX
            );
        }

        return response()->streamDownload(function () use ($keyQuery, $languageCodes) {
            $output = fopen('php://output', 'w');

            // Helps Excel detect UTF-8 correctly for Bangla and other non-Latin text.
            fwrite($output, "\xEF\xBB\xBF");

            fputcsv($output, array_merge(['key'], $languageCodes));

            $keyQuery->chunk(500, function ($keys) use ($output, $languageCodes) {
                $translationRows = Translation::query()
                    ->select(
                        'translations.group',
                        'translations.key',
                        'translations.locale',
                        'translations.value'
                    )
                    ->when(count($languageCodes) > 0, function ($query) use ($languageCodes) {
                        $query->whereIn('translations.locale', $languageCodes);
                    })
                    ->whereIn('translations.key', $keys->pluck('key'))
                    ->orderByRaw("CASE translations.group WHEN 'shared' THEN 0 WHEN 'backend' THEN 1 WHEN 'frontend' THEN 2 ELSE 3 END")
                    ->get()
                    ->groupBy('key');

                foreach ($keys as $row) {
                    $rowKey = $row->key;
                    $values = [];

                    foreach ($translationRows->get($rowKey, collect()) as $item) {
                        if (! array_key_exists($item->locale, $values) || blank($values[$item->locale])) {
                            $values[$item->locale] = $item->value;
                        }
                    }

                    fputcsv($output, array_merge(
                        [$rowKey],
                        array_map(fn ($code) => $values[$code] ?? '', $languageCodes)
                    ));
                }

                return true;
            });

            fclose($output);
        }, $fileName, [
            'Content-Type' => 'text/csv; charset=UTF-8',
        ]);
    }

    public function import(TranslationImportRequest $request, $locale = null)
    {
        $localeParam = filled($locale) && $locale !== 'null' ? $locale : null;
        $selectedLocale = null;

        if ($localeParam) {
            $selectedLocale = Language::query()
                ->where('code', $localeParam)
                ->value('code');

            if (! $selectedLocale) {
                return response()->json(['message' => 'Language not found.'], 404);
            }
        }

        $import = new TranslationsImport(
            $selectedLocale,
            $request->input('duplicate_strategy', 'fill_empty')
        );
        DB::transaction(fn () => Excel::import($import, $request->file('file')));
        $selectedLocale
            ? $this->forgetTranslationCache($selectedLocale)
            : $this->forgetTranslationCaches(Language::query()->pluck('code')->all());

        return response()->json(['success' => true, 'summary' => $import->summary()]);
    }

    public function autoTranslate(Request $request, MachineTranslationService $translator)
    {
        $validated = $request->validate([
            'text' => 'required|string',
            'target' => 'required|string|max:10',
            'source' => 'nullable|string|max:10',
        ]);

        if (! $this->autoTranslateEnabled()) {
            return response()->json([
                'message' => 'Auto translation is disabled in Translation Settings.',
            ], 422);
        }

        if (! $translator->configured()) {
            return response()->json([
                'message' => 'Translation provider is not configured. Please configure and test a provider in Translation Settings before running auto translation.',
            ], 422);
        }

        $sourceLocale = $this->preferredAutoTranslateSource($validated['source'] ?? null);

        if (! $sourceLocale) {
            return response()->json([
                'message' => 'English source language was not found.',
            ], 422);
        }

        if ($translator->normalizeLocale($validated['target']) === $translator->normalizeLocale($sourceLocale)) {
            return response()->json([
                'message' => 'English is the source language. Auto translation runs from English to other languages only.',
            ], 422);
        }

        try {
            $translatedText = $translator->translate(
                $validated['text'],
                $validated['target'],
                $sourceLocale
            );
        } catch (\Throwable $error) {
            return response()->json([
                'message' => $error->getMessage() ?: 'Auto translation failed.',
            ], 422);
        }

        return response()->json([
            'translatedText' => $translatedText,
            'provider' => $translator->provider(),
            'source' => $translator->normalizeLocale($sourceLocale),
            'target' => $translator->normalizeLocale($validated['target']),
        ]);
    }

    public function providerSettings(
        MachineTranslationService $translator,
        QueueAvailabilityService $queueAvailability,
    ) {
        $settings = $this->translationProviderSettings();

        return response()->json([
            'settings' => $this->sanitizedProviderSettings($settings),
            'providers' => $this->translationProviderMeta($settings),
            'activeProvider' => $translator->provider(),
            'activeProviderConfigured' => $translator->configured(),
            'autoTranslateEnabled' => $this->autoTranslateEnabled($settings),
            'autoTranslateQueue' => $queueAvailability->forFeature('translations', 'low'),
            'storage' => 'database',
        ]);
    }

    public function updateProviderSettings(Request $request)
    {
        $validated = $request->validate([
            'provider' => ['required', Rule::in($this->supportedTranslationProviders())],
            'auto_translate_enabled' => ['nullable', 'boolean'],
            'google.key' => ['nullable', 'string', 'max:2000'],
            'microsoft.key' => ['nullable', 'string', 'max:2000'],
            'microsoft.region' => ['nullable', 'string', 'max:80'],
            'microsoft.endpoint' => ['nullable', 'url', 'max:255'],
            'deepl.key' => ['nullable', 'string', 'max:2000'],
            'deepl.endpoint' => ['nullable', 'url', 'max:255'],
            'libretranslate.url' => ['nullable', 'url', 'max:255'],
            'libretranslate.key' => ['nullable', 'string', 'max:2000'],
            'mymemory.email' => ['nullable', 'email', 'max:255'],
            'mymemory.key' => ['nullable', 'string', 'max:2000'],
        ]);

        $settings = $this->translationProviderSettings();
        $settings['provider'] = $validated['provider'];
        $settings['auto_translate_enabled'] = $request->has('auto_translate_enabled')
            ? $request->boolean('auto_translate_enabled')
            : $this->autoTranslateEnabled($settings);

        foreach ([
            'microsoft.region',
            'microsoft.endpoint',
            'deepl.endpoint',
            'libretranslate.url',
            'mymemory.email',
        ] as $path) {
            if ($request->has($path)) {
                data_set($settings, $path, data_get($validated, $path));
            }
        }

        foreach ($this->translationProviderSecretPaths() as $path) {
            $value = data_get($validated, $path);

            if (filled($value)) {
                data_set($settings, $path, Crypt::encryptString($value));
            }
        }

        SiteSettingService::updateOrCreate('translation_settings', $settings);

        return response()->json([
            'message' => 'Translation provider settings saved to database successfully.',
            'settings' => $this->sanitizedProviderSettings($settings),
            'providers' => $this->translationProviderMeta($settings),
            'autoTranslateEnabled' => $this->autoTranslateEnabled($settings),
            'storage' => 'database',
        ]);
    }

    public function testProvider(Request $request, MachineTranslationService $translator)
    {
        $validated = $request->validate([
            'provider' => ['required', Rule::in($this->supportedTranslationProviders())],
            'text' => ['required', 'string'],
            'target' => ['required', 'string', 'max:10'],
            'source' => ['nullable', 'string', 'max:10'],
            'google.key' => ['nullable', 'string', 'max:2000'],
            'microsoft.key' => ['nullable', 'string', 'max:2000'],
            'microsoft.region' => ['nullable', 'string', 'max:80'],
            'microsoft.endpoint' => ['nullable', 'url', 'max:255'],
            'deepl.key' => ['nullable', 'string', 'max:2000'],
            'deepl.endpoint' => ['nullable', 'url', 'max:255'],
            'libretranslate.url' => ['nullable', 'url', 'max:255'],
            'libretranslate.key' => ['nullable', 'string', 'max:2000'],
            'mymemory.email' => ['nullable', 'email', 'max:255'],
            'mymemory.key' => ['nullable', 'string', 'max:2000'],
        ]);

        $overrideSettings = $this->providerTestSettings($validated);
        $testTranslator = $translator->withSettings($overrideSettings);

        if (! $testTranslator->configured()) {
            return response()->json([
                'message' => 'Selected translation provider is not configured.',
            ], 422);
        }

        $sourceLocale = $this->preferredAutoTranslateSource($validated['source'] ?? null);

        if (! $sourceLocale) {
            return response()->json([
                'message' => 'English source language was not found.',
            ], 422);
        }

        if ($testTranslator->normalizeLocale($validated['target']) === $testTranslator->normalizeLocale($sourceLocale)) {
            return response()->json([
                'message' => 'English is the source language. Auto translation runs from English to other languages only.',
            ], 422);
        }

        try {
            $translatedText = $testTranslator->translate(
                $validated['text'],
                $validated['target'],
                $sourceLocale
            );
        } catch (\Throwable $error) {
            return response()->json([
                'message' => $error->getMessage() ?: 'Provider test failed.',
            ], 422);
        }

        return response()->json([
            'translatedText' => $translatedText,
            'provider' => $testTranslator->provider(),
            'source' => $testTranslator->normalizeLocale($sourceLocale),
            'target' => $testTranslator->normalizeLocale($validated['target']),
        ]);
    }

    public function autoTranslateLanguage(
        Request $request,
        MachineTranslationService $translator,
        QueueAvailabilityService $queueAvailability,
        string $locale,
    ) {
        $validated = $request->validate([
            'group' => ['nullable', 'string', Rule::in($this->supportedTranslationGroups())],
            'source' => ['nullable', 'string', 'max:10'],
        ]);
        $group = isset($validated['group']) ? $this->normalizeTranslationGroup($validated['group']) : null;

        $targetLanguage = Language::query()
            ->select('id', 'code', 'label')
            ->where('code', $locale)
            ->first();

        if (! $targetLanguage) {
            return response()->json(['message' => 'Language not found.'], 404);
        }

        if (strtolower($targetLanguage->code) === 'en') {
            $filledCount = $this->fillEnglishFallbackValues($group);

            return response()->json([
                'message' => $filledCount > 0
                    ? "English fallback values generated. {$filledCount} empty values were filled from keys."
                    : 'English values are already filled. No empty values were found.',
                'job_id' => null,
                'status' => [
                    'id' => null,
                    'status' => 'completed',
                    'target' => 'en',
                    'source' => 'en',
                    'group' => $group,
                    'total' => $filledCount,
                    'processed' => $filledCount,
                    'saved' => $filledCount,
                    'message' => $filledCount > 0
                        ? "English fallback values generated. {$filledCount} empty values were filled from keys."
                        : 'English values are already filled. No empty values were found.',
                    'finished_at' => now()->toISOString(),
                ],
                'target' => 'en',
                'source' => 'en',
                'group' => $group,
            ]);
        }

        $sourceLocale = $this->preferredAutoTranslateSource($validated['source'] ?? null);

        if (! $sourceLocale || $sourceLocale === $targetLanguage->code) {
            return response()->json([
                'message' => 'English source language was not found. Please add English language first.',
            ], 422);
        }

        if (! $this->autoTranslateEnabled()) {
            $message = 'Auto translation is disabled in Translation Settings.';

            return response()->json([
                'message' => $message,
                'job_id' => null,
                'status' => [
                    'id' => null,
                    'status' => 'failed',
                    'target' => $targetLanguage->code,
                    'source' => $sourceLocale,
                    'group' => $group,
                    'total' => 0,
                    'processed' => 0,
                    'saved' => 0,
                    'message' => $message,
                    'finished_at' => now()->toISOString(),
                ],
                'target' => $targetLanguage->code,
                'source' => $sourceLocale,
                'group' => $group,
            ], 422);
        }

        if (! $translator->configured()) {
            $message = 'Translation provider is not configured. Please configure and test a provider in Translation Settings before running auto translation.';

            return response()->json([
                'message' => $message,
                'job_id' => null,
                'status' => [
                    'id' => null,
                    'status' => 'failed',
                    'target' => $targetLanguage->code,
                    'source' => $sourceLocale,
                    'group' => $group,
                    'total' => 0,
                    'processed' => 0,
                    'saved' => 0,
                    'message' => $message,
                    'finished_at' => now()->toISOString(),
                ],
                'target' => $targetLanguage->code,
                'source' => $sourceLocale,
                'group' => $group,
            ], 422);
        }

        $queueStatus = $queueAvailability->forFeature('translations', 'low');

        if (! ($queueStatus['can_queue'] ?? false)) {
            $message = $queueStatus['message'] ?? 'Background translation is not available.';

            return response()->json([
                'message' => $message,
                'job_id' => null,
                'status' => [
                    'id' => null,
                    'status' => 'failed',
                    'target' => $targetLanguage->code,
                    'source' => $sourceLocale,
                    'group' => $group,
                    'total' => 0,
                    'processed' => 0,
                    'saved' => 0,
                    'message' => $message,
                    'finished_at' => now()->toISOString(),
                ],
                'target' => $targetLanguage->code,
                'source' => $sourceLocale,
                'group' => $group,
            ], 422);
        }

        $jobId = (string) Str::uuid();
        $total = $this->countMissingAutoTranslations($targetLanguage->code, $sourceLocale, $group);

        if ($total === 0) {
            return response()->json([
                'message' => "All values are already translated for {$targetLanguage->label}. No queue job was started.",
                'job_id' => null,
                'status' => [
                    'id' => null,
                    'status' => 'completed',
                    'target' => $targetLanguage->code,
                    'source' => $sourceLocale,
                    'group' => $group,
                    'total' => 0,
                    'processed' => 0,
                    'saved' => 0,
                    'message' => 'All values are already translated. No empty values were found.',
                    'finished_at' => now()->toISOString(),
                ],
                'target' => $targetLanguage->code,
                'source' => $sourceLocale,
                'group' => $group,
            ]);
        }

        Cache::put(AutoTranslateLanguageTranslations::statusCacheKey($jobId), [
            'id' => $jobId,
            'status' => 'queued',
            'target' => $targetLanguage->code,
            'source' => $sourceLocale,
            'group' => $group,
            'total' => $total,
            'processed' => 0,
            'saved' => 0,
            'message' => ($queueStatus['worker_online'] ?? false)
                ? "Auto translation queued. {$total} empty values will be translated in the background."
                : "Auto translation queued. {$total} empty values will start when the translation worker runs.",
            'created_at' => now()->toISOString(),
        ], now()->addHours(6));

        QueueDispatchService::dispatch(
            feature: 'translations',
            job: new AutoTranslateLanguageTranslations($targetLanguage->code, $sourceLocale, $group, $jobId),
            createdBy: $request->user()?->id,
            allowSyncFallback: false,
        );

        return response()->json([
            'message' => ($queueStatus['worker_online'] ?? false)
                ? "Auto translation started for {$targetLanguage->label}. Only empty values will be translated."
                : "Auto translation was queued for {$targetLanguage->label} and will start when the worker runs.",
            'job_id' => $jobId,
            'status' => Cache::get(AutoTranslateLanguageTranslations::statusCacheKey($jobId)),
            'target' => $targetLanguage->code,
            'source' => $sourceLocale,
            'group' => $group,
        ]);
    }

    public function autoTranslateLanguageStatus(string $jobId)
    {
        $status = Cache::get(AutoTranslateLanguageTranslations::statusCacheKey($jobId));

        if (! $status) {
            return response()->json([
                'message' => 'Auto translation status was not found. It may have expired.',
            ], 404);
        }

        return response()->json($this->autoTranslateStatusWithTimeout($status));
    }

    public function cancelAutoTranslateLanguage(string $jobId)
    {
        $cacheKey = AutoTranslateLanguageTranslations::statusCacheKey($jobId);
        $status = Cache::get($cacheKey);

        if (! $status) {
            return response()->json([
                'message' => 'Auto translation status was not found. It may have expired.',
            ], 404);
        }

        $currentStatus = $status['status'] ?? null;

        if (in_array($currentStatus, ['completed', 'failed', 'cancelled'], true)) {
            return response()->json($status);
        }

        $isQueued = $currentStatus === 'queued';
        $processed = (int) ($status['processed'] ?? 0);
        $total = (int) ($status['total'] ?? 0);
        $remaining = max(0, $total - $processed);

        $status = array_merge($status, [
            'status' => $isQueued ? 'cancelled' : 'cancel_requested',
            'message' => $isQueued
                ? "Auto translation stopped. {$processed} of {$total} processed; {$remaining} not processed."
                : 'Stopping auto translation after the current batch finishes...',
            'updated_at' => now()->toISOString(),
        ]);

        if ($isQueued) {
            $status['finished_at'] = now()->toISOString();
        }

        Cache::put($cacheKey, $status, now()->addHours(6));

        return response()->json($status);
    }

    public function autoTranslateKey(Request $request, MachineTranslationService $translator, string $locale)
    {
        $validated = $request->validate([
            'key' => ['required', 'string', 'max:255'],
            'group' => ['nullable', 'string', Rule::in($this->supportedTranslationGroups())],
            'source' => ['nullable', 'string', 'max:10'],
            'preview' => ['nullable', 'boolean'],
        ]);
        $group = $this->normalizeTranslationGroup($validated['group'] ?? self::GROUP_SHARED);

        $targetLanguage = Language::query()
            ->select('id', 'code', 'label')
            ->where('code', $locale)
            ->first();

        if (! $targetLanguage) {
            return response()->json(['message' => 'Language not found.'], 404);
        }

        if (strtolower($targetLanguage->code) === 'en') {
            $existingTranslation = Translation::query()
                ->where('locale', 'en')
                ->where('group', $group)
                ->where('key', $validated['key'])
                ->first(['id', 'group', 'key', 'locale', 'value']);

            $fallbackValue = $this->prepareTranslationValueForLocale('en', $validated['key'], $existingTranslation?->value);

            if ($request->boolean('preview')) {
                return response()->json([
                    'message' => 'English fallback preview generated.',
                    'translation' => [
                        'id' => $existingTranslation?->id,
                        'group' => $group,
                        'key' => $validated['key'],
                        'locale' => 'en',
                        'value' => $fallbackValue,
                        'saved' => false,
                        'original_value' => $existingTranslation?->value,
                    ],
                    'source' => 'en',
                    'target' => 'en',
                ]);
            }

            $translation = Translation::updateOrCreate(
                [
                    'locale' => 'en',
                    'group' => $group,
                    'key' => $validated['key'],
                ],
                [
                    'value' => $fallbackValue,
                ]
            );

            $this->putCachedTranslationValue('en', $group, $translation->key, $translation->value);

            return response()->json([
                'message' => 'English value filled from key successfully.',
                'translation' => [
                    'id' => $translation->id,
                    'group' => $translation->group,
                    'key' => $translation->key,
                    'locale' => $translation->locale,
                    'value' => $translation->value,
                ],
                'source' => 'en',
                'target' => 'en',
            ]);
        }

        $sourceLocale = $this->preferredAutoTranslateSource($validated['source'] ?? null);

        if (! $sourceLocale || $sourceLocale === $targetLanguage->code) {
            return response()->json([
                'message' => 'English source language was not found. Please add English language first.',
            ], 422);
        }

        if (! $this->autoTranslateEnabled()) {
            return response()->json([
                'message' => 'Auto translation is disabled in Translation Settings.',
            ], 422);
        }

        if (! $translator->configured()) {
            return response()->json([
                'message' => 'Translation provider is not configured.',
            ], 422);
        }

        $sourceValue = Translation::query()
            ->where('locale', $sourceLocale)
            ->where('group', $group)
            ->where('key', $validated['key'])
            ->value('value');

        $sourceValue = filled($sourceValue)
            ? $sourceValue
            : $this->normalizeTranslationFallback($validated['key']);

        try {
            $translatedText = $translator->translate($sourceValue, $targetLanguage->code, $sourceLocale);
        } catch (\Throwable $error) {
            return response()->json([
                'message' => $error->getMessage() ?: 'Auto translation failed.',
            ], 422);
        }

        if ($request->boolean('preview')) {
            $existingTranslation = Translation::query()
                ->where('locale', $targetLanguage->code)
                ->where('group', $group)
                ->where('key', $validated['key'])
                ->first(['id', 'group', 'key', 'locale', 'value']);

            return response()->json([
                'message' => 'Translation preview generated.',
                'translation' => [
                    'id' => $existingTranslation?->id,
                    'group' => $group,
                    'key' => $validated['key'],
                    'locale' => $targetLanguage->code,
                    'value' => $translatedText,
                    'saved' => false,
                    'original_value' => $existingTranslation?->value,
                ],
                'source' => $sourceLocale,
                'target' => $targetLanguage->code,
            ]);
        }

        $translation = Translation::updateOrCreate(
            [
                'locale' => $targetLanguage->code,
                'group' => $group,
                'key' => $validated['key'],
            ],
            [
                'value' => $translatedText,
            ]
        );

        $this->putCachedTranslationValue($targetLanguage->code, $group, $translation->key, $translation->value);

        return response()->json([
            'message' => 'Key translated successfully.',
            'translation' => [
                'id' => $translation->id,
                'group' => $translation->group,
                'key' => $translation->key,
                'locale' => $translation->locale,
                'value' => $translation->value,
            ],
            'source' => $sourceLocale,
            'target' => $targetLanguage->code,
        ]);
    }

    private function translationCacheKey(string $locale, string $group, ?string $prefix = null): string
    {
        $scope = $prefix ? 'prefix.'.md5($prefix) : 'all';

        return "translations.map.{$locale}.{$group}.{$scope}";
    }

    private function translationPrefixCacheIndexKey(string $locale, string $group): string
    {
        return "translations.map_prefixes.{$locale}.{$group}";
    }

    private function rememberTranslationPrefixCache(string $locale, string $group, ?string $prefix): void
    {
        if (! $prefix) {
            return;
        }

        $indexKey = $this->translationPrefixCacheIndexKey($locale, $group);
        $prefixes = Cache::get($indexKey, []);
        $prefixes[] = $prefix;

        Cache::put($indexKey, array_values(array_unique($prefixes)), now()->addDay());
    }

    private function autoTranslateStatusWithTimeout(array $status): array
    {
        if (! in_array($status['status'] ?? null, ['queued', 'running', 'cancel_requested'], true)) {
            return $status;
        }

        $lastActivity = $status['updated_at'] ?? $status['started_at'] ?? $status['created_at'] ?? null;

        if (! $lastActivity) {
            return $status;
        }

        try {
            $lastActivityAt = Carbon::parse($lastActivity);
        } catch (\Throwable) {
            return $status;
        }

        $isQueued = ($status['status'] ?? null) === 'queued';
        $isStopping = ($status['status'] ?? null) === 'cancel_requested';
        $staleAfterSeconds = $isQueued ? 120 : 300;

        if ($lastActivityAt->greaterThan(now()->subSeconds($staleAfterSeconds))) {
            return $status;
        }

        $status = array_merge($status, [
            'status' => $isStopping ? 'cancelled' : 'failed',
            'stale' => true,
            'message' => $isStopping
                ? 'Auto translation stopped. The completed translations remain saved.'
                : ($isQueued
                    ? 'Auto translation is still queued. Please make sure the queue worker is running: php artisan queue:work'
                    : 'Auto translation stopped updating. Please check the translation provider settings, API key, queue worker, and Laravel logs before retrying.'),
            'finished_at' => now()->toISOString(),
        ]);

        if (! empty($status['id'])) {
            Cache::put(AutoTranslateLanguageTranslations::statusCacheKey($status['id']), $status, now()->addHours(6));
        }

        return $status;
    }

    private function countMissingAutoTranslations(string $targetLocale, string $sourceLocale, ?string $group = null): int
    {
        return (int) DB::table('translations as source_translations')
            ->where('source_translations.locale', $sourceLocale)
            ->when($group, fn ($query) => $query->where('source_translations.group', $group))
            ->whereNotExists(function ($query) use ($targetLocale) {
                $query->select(DB::raw(1))
                    ->from('translations as target_translations')
                    ->whereColumn('target_translations.group', 'source_translations.group')
                    ->whereColumn('target_translations.key', 'source_translations.key')
                    ->where('target_translations.locale', $targetLocale)
                    ->whereNotNull('target_translations.value')
                    ->where('target_translations.value', '!=', '');
            })
            ->count();
    }

    private function translationResolveLockKey(string $locale, string $group, string $key): string
    {
        return 'translations.resolve.'.md5("{$locale}:{$group}:{$key}");
    }

    private function getCachedTranslationMap(string $locale, string $group, ?string $prefix = null)
    {
        $group = $this->normalizeTranslationGroup($group);
        $prefix = $this->normalizeTranslationPrefix($prefix);
        $this->rememberTranslationPrefixCache($locale, $group, $prefix);

        return Cache::remember($this->translationCacheKey($locale, $group, $prefix), now()->addDay(), function () use ($locale, $group, $prefix) {
            return Translation::query()
                ->where('locale', $locale)
                ->whereIn('group', [self::GROUP_SHARED, $group])
                ->when($prefix, fn ($query) => $query->where('key', 'like', $prefix.'.%'))
                ->orderByRaw('CASE WHEN `group` = ? THEN 0 ELSE 1 END', [self::GROUP_SHARED])
                ->orderBy('key')
                ->get(['key', 'value'])
                ->pluck('value', 'key')
                ->toArray();
        });
    }

    private function putCachedTranslationValue(string $locale, string $group, string $key, ?string $value): void
    {
        $group = $this->normalizeTranslationGroup($group);

        if ($group === self::GROUP_SHARED) {
            $this->forgetTranslationCache($locale);

            return;
        }

        $translations = $this->getCachedTranslationMap($locale, $group);
        $translations[$key] = $value;

        Cache::put($this->translationCacheKey($locale, $group), $translations, now()->addDay());

        $prefix = str_contains($key, '.') ? Str::before($key, '.') : null;

        if ($prefix) {
            $prefixTranslations = $this->getCachedTranslationMap($locale, $group, $prefix);
            $prefixTranslations[$key] = $value;

            Cache::put($this->translationCacheKey($locale, $group, $prefix), $prefixTranslations, now()->addDay());
        }

        CacheManagementService::touchTranslationsVersion();
    }

    private function forgetTranslationCache(string $locale, ?string $group = null): void
    {
        $normalizedGroup = $group ? $this->normalizeTranslationGroup($group) : null;
        $groups = $normalizedGroup && $normalizedGroup !== self::GROUP_SHARED
            ? [$normalizedGroup]
            : $this->supportedTranslationGroups();

        foreach ($groups as $translationGroup) {
            Cache::forget($this->translationCacheKey($locale, $translationGroup));

            foreach (Cache::get($this->translationPrefixCacheIndexKey($locale, $translationGroup), []) as $prefix) {
                Cache::forget($this->translationCacheKey($locale, $translationGroup, $prefix));
            }

            Cache::forget($this->translationPrefixCacheIndexKey($locale, $translationGroup));
        }

        CacheManagementService::touchTranslationsVersion();
    }

    private function forgetTranslationCaches(array $locales, ?string $group = null): void
    {
        foreach (array_filter(array_unique($locales)) as $locale) {
            $this->forgetTranslationCache($locale, $group);
        }
    }

    private function translationGroup(Request $request, string $default = self::GROUP_SHARED): string
    {
        return $this->normalizeTranslationGroup($request->query('group', $request->input('group', $default)));
    }

    private function translationPrefix(Request $request): ?string
    {
        return $this->normalizeTranslationPrefix($request->query('prefix', $request->input('prefix')));
    }

    private function normalizeTranslationPrefix(?string $prefix): ?string
    {
        $prefix = trim((string) $prefix);
        $prefix = trim($prefix, '.');

        if ($prefix === '') {
            return null;
        }

        return preg_match('/^[A-Za-z0-9_.-]+$/', $prefix) ? $prefix : null;
    }

    private function normalizeTranslationGroup(?string $group): string
    {
        $group = strtolower(trim((string) $group));

        return in_array($group, $this->supportedTranslationGroups(), true)
            ? $group
            : self::GROUP_SHARED;
    }

    private function supportedTranslationGroups(): array
    {
        return [self::GROUP_BACKEND, self::GROUP_FRONTEND, self::GROUP_SHARED];
    }

    private function translationIdentity(?string $group, string $key): string
    {
        return ($group ?: self::GROUP_SHARED).':'.$key;
    }

    private function applyTranslationPairJoin($query, array $pairs, string $table = 'translations'): void
    {
        if (empty($pairs)) {
            $query->whereRaw('1 = 0');

            return;
        }

        $groups = array_values(array_unique(array_map(
            fn (array $pair) => $pair['group'] ?: self::GROUP_SHARED,
            $pairs
        )));
        $keys = array_values(array_unique(array_column($pairs, 'key')));

        $query->whereIn("{$table}.group", $groups)
            ->whereIn("{$table}.key", $keys);
    }

    private function translationProviderSettings(): array
    {
        $savedSettings = site_settings('translation_settings', [], null, true);

        return is_array($savedSettings)
            ? array_replace_recursive($this->defaultTranslationProviderSettings(), $savedSettings)
            : $this->defaultTranslationProviderSettings();
    }

    private function sanitizedProviderSettings(array $settings): array
    {
        return [
            'provider' => data_get($settings, 'provider', 'mymemory'),
            'auto_translate_enabled' => $this->autoTranslateEnabled($settings),
            'google' => [
                'key' => $this->translationCredentialValue($settings, 'google.key'),
                'has_key' => $this->hasTranslationCredential($settings, 'google.key'),
            ],
            'microsoft' => [
                'key' => $this->translationCredentialValue($settings, 'microsoft.key'),
                'has_key' => $this->hasTranslationCredential($settings, 'microsoft.key'),
                'region' => data_get($settings, 'microsoft.region', ''),
                'endpoint' => data_get($settings, 'microsoft.endpoint', 'https://api.cognitive.microsofttranslator.com'),
            ],
            'deepl' => [
                'key' => $this->translationCredentialValue($settings, 'deepl.key'),
                'has_key' => $this->hasTranslationCredential($settings, 'deepl.key'),
                'endpoint' => data_get($settings, 'deepl.endpoint', 'https://api-free.deepl.com/v2'),
            ],
            'libretranslate' => [
                'key' => $this->translationCredentialValue($settings, 'libretranslate.key'),
                'has_key' => $this->hasTranslationCredential($settings, 'libretranslate.key'),
                'url' => data_get($settings, 'libretranslate.url', 'https://libretranslate.com'),
            ],
            'mymemory' => [
                'key' => $this->translationCredentialValue($settings, 'mymemory.key'),
                'has_key' => $this->hasTranslationCredential($settings, 'mymemory.key'),
                'email' => data_get($settings, 'mymemory.email', ''),
            ],
        ];
    }

    private function translationProviderMeta(array $settings): array
    {
        return [
            [
                'key' => 'mymemory',
                'name' => 'MyMemory',
                'badge' => 'Free default',
                'plan' => 'Free',
                'configured' => true,
                'reference' => 'https://mymemory.translated.net/doc/spec.php',
                'env' => "TRANSLATION_PROVIDER=mymemory\nMYMEMORY_EMAIL=admin@example.com\nMYMEMORY_KEY=optional_key",
            ],
            [
                'key' => 'libretranslate',
                'name' => 'LibreTranslate',
                'badge' => 'Free self-host',
                'plan' => 'Free',
                'configured' => filled(data_get($settings, 'libretranslate.url', 'https://libretranslate.com')),
                'reference' => 'https://docs.libretranslate.com/',
                'env' => "TRANSLATION_PROVIDER=libretranslate\nLIBRETRANSLATE_URL=https://libretranslate.com\nLIBRETRANSLATE_KEY=optional_key",
            ],
            [
                'key' => 'google',
                'name' => 'Google Cloud Translation',
                'badge' => 'Paid scale',
                'plan' => 'Paid',
                'configured' => $this->hasTranslationCredential($settings, 'google.key'),
                'reference' => 'https://cloud.google.com/translate/docs',
                'env' => "TRANSLATION_PROVIDER=google\nGOOGLE_TRANSLATE_KEY=your_google_api_key",
            ],
            [
                'key' => 'microsoft',
                'name' => 'Microsoft Translator',
                'badge' => 'Paid enterprise',
                'plan' => 'Paid',
                'configured' => $this->hasTranslationCredential($settings, 'microsoft.key'),
                'reference' => 'https://learn.microsoft.com/azure/ai-services/translator/',
                'env' => "TRANSLATION_PROVIDER=microsoft\nMICROSOFT_TRANSLATOR_KEY=your_microsoft_key\nMICROSOFT_TRANSLATOR_REGION=global\nMICROSOFT_TRANSLATOR_ENDPOINT=https://api.cognitive.microsofttranslator.com",
            ],
            [
                'key' => 'deepl',
                'name' => 'DeepL',
                'badge' => 'Paid quality',
                'plan' => 'Paid',
                'configured' => $this->hasTranslationCredential($settings, 'deepl.key'),
                'reference' => 'https://developers.deepl.com/',
                'env' => "TRANSLATION_PROVIDER=deepl\nDEEPL_API_KEY=your_deepl_key\nDEEPL_API_ENDPOINT=https://api-free.deepl.com/v2",
            ],
        ];
    }

    private function hasTranslationCredential(array $settings, string $path): bool
    {
        return filled(data_get($settings, $path));
    }

    private function autoTranslateEnabled(?array $settings = null): bool
    {
        $settings ??= $this->translationProviderSettings();

        return (bool) data_get($settings, 'auto_translate_enabled', true);
    }

    private function preferredAutoTranslateSource(?string $sourceLocale = null): ?string
    {
        $sourceLocale = strtolower(trim((string) $sourceLocale));

        if ($sourceLocale !== '') {
            return $sourceLocale;
        }

        return Language::query()->where('code', 'en')->value('code')
            ?: Translation::query()->where('locale', 'en')->value('locale')
            ?: null;
    }

    private function normalizeTranslationKey(string $key): string
    {
        $key = trim($key);

        if ($key === '') {
            return '';
        }

        if (preg_match('/^[a-z0-9_-]+(\.[a-z0-9_-]+)+$/', $key)) {
            return $key;
        }

        $key = preg_replace('/([a-z0-9])([A-Z])/', '$1 $2', $key);
        $key = strtolower($key);
        $key = preg_replace('/[^a-z0-9]+/', '_', $key);
        $key = trim($key, '_');

        return preg_replace('/_+/', '_', $key) ?: trim($key);
    }

    private function normalizeTranslationFallback(string $key, ?string $fallback = null): string
    {
        $fallback = trim((string) $fallback);

        if (filled($fallback) && $fallback !== $key) {
            return $fallback;
        }

        $keyLabel = str_contains($key, '.') ? Str::afterLast($key, '.') : $key;
        $label = Str::headline(str_replace(['_', '-'], ' ', $keyLabel));

        return $label !== '' ? $label : $key;
    }

    private function prepareTranslationValueForLocale(?string $locale, string $key, ?string $value = null): string
    {
        $value = trim((string) $value);

        if ($value !== '') {
            return $value;
        }

        return strtolower(trim((string) $locale)) === 'en'
            ? $this->normalizeTranslationFallback($key)
            : '';
    }

    private function resolveTranslationKey(string $locale, string $group, string $originalKey, ?string $value = null)
    {
        $locale = strtolower(trim((string) $locale));
        $group = $this->normalizeTranslationGroup($group);
        $originalKey = trim($originalKey);
        $key = $this->normalizeTranslationKey($originalKey);

        if ($key === '') {
            return response()->json([
                'message' => 'Translation key is invalid.',
            ], 422);
        }

        $fallback = $this->normalizeTranslationFallback($key, $value);
        $persistedValue = $this->prepareTranslationValueForLocale($locale, $key, $value);
        $translations = $this->getCachedTranslationMap($locale, $group);

        foreach ($this->translationLookupKeys($originalKey, $key) as $lookupKey) {
            if (isset($translations[$lookupKey]) && filled($translations[$lookupKey])) {
                if ($this->translationValueNeedsHumanFallback($translations[$lookupKey], $key)) {
                    continue;
                }

                return response()->json([
                    'locale' => $locale,
                    'group' => $group,
                    'key' => $lookupKey,
                    'value' => $translations[$lookupKey],
                    'created' => false,
                    'source' => 'backend_cache',
                ]);
            }
        }

        try {
            $translation = Cache::lock($this->translationResolveLockKey($locale, $group, $key), 10)->block(3, function () use ($locale, $group, $originalKey, $key, $fallback, $persistedValue) {
                $lookupKeys = $this->translationLookupKeys($originalKey, $key);

                $translation = Translation::query()
                    ->where('locale', $locale)
                    ->where('group', $group)
                    ->whereIn('key', $lookupKeys)
                    ->first();

                if ($translation) {
                    if ($this->translationValueNeedsHumanFallback($translation->value, $key) && $locale === 'en') {
                        $translation->forceFill(['value' => $fallback])->save();
                    }

                    return $translation;
                }

                if ($locale !== 'en') {
                    return null;
                }

                return Translation::create([
                    'locale' => $locale,
                    'group' => $group,
                    'key' => $key,
                    'value' => $persistedValue,
                ]);
            });
        } catch (LockTimeoutException) {
            return response()->json([
                'message' => 'Translation key is being created. Please retry.',
            ], 409);
        }

        if (! $translation) {
            return response()->json([
                'locale' => $locale,
                'group' => $group,
                'key' => $key,
                'value' => $fallback,
                'created' => false,
                'source' => 'fallback_only',
            ]);
        }

        $resolvedValue = (
            filled($translation->value)
            && ! $this->translationValueNeedsHumanFallback($translation->value, $key)
        ) ? $translation->value : $fallback;
        $this->putCachedTranslationValue($locale, $group, $key, $resolvedValue);

        return response()->json([
            'locale' => $locale,
            'group' => $group,
            'key' => $key,
            'value' => $resolvedValue,
            'created' => $translation->wasRecentlyCreated,
            'source' => $translation->wasRecentlyCreated ? 'inserted' : 'database',
        ]);
    }

    private function fillEnglishFallbackValues(?string $group = null): int
    {
        $translationKeys = Translation::query()
            ->select('group', 'key')
            ->when($group, fn ($query) => $query->where('group', $group))
            ->distinct()
            ->get();

        $filledCount = 0;
        $touchedGroups = [];

        foreach ($translationKeys as $translationKey) {
            $normalizedGroup = $this->normalizeTranslationGroup($translationKey->group);

            $translation = Translation::query()->firstOrNew([
                'locale' => 'en',
                'group' => $normalizedGroup,
                'key' => $translationKey->key,
            ]);

            if (filled($translation->value)) {
                continue;
            }

            $translation->forceFill([
                'value' => $this->prepareTranslationValueForLocale('en', $translation->key, $translation->value),
            ])->save();

            $filledCount++;
            $touchedGroups[$normalizedGroup] = true;
        }

        foreach (array_keys($touchedGroups) as $translationGroup) {
            $this->forgetTranslationCache('en', $translationGroup);
        }

        return $filledCount;
    }

    private function translationValueNeedsHumanFallback(?string $value, string $key): bool
    {
        return trim((string) $value) === trim($key);
    }

    private function translationLookupKeys(string $originalKey, string $normalizedKey): array
    {
        return array_values(array_filter(array_unique([
            trim($originalKey),
            trim($normalizedKey),
        ])));
    }

    private function translationCredentialValue(array $settings, string $path): string
    {
        $value = data_get($settings, $path);

        if (! filled($value)) {
            return '';
        }

        try {
            return Crypt::decryptString($value);
        } catch (\Throwable) {
            return (string) $value;
        }
    }

    private function supportedTranslationProviders(): array
    {
        return ['google', 'microsoft', 'deepl', 'libretranslate', 'mymemory'];
    }

    private function translationProviderSecretPaths(): array
    {
        return [
            'google.key',
            'microsoft.key',
            'deepl.key',
            'libretranslate.key',
            'mymemory.key',
        ];
    }

    private function defaultTranslationProviderSettings(): array
    {
        return [
            'provider' => 'mymemory',
            'auto_translate_enabled' => true,
            'google' => [
                'key' => null,
            ],
            'microsoft' => [
                'key' => null,
                'region' => null,
                'endpoint' => 'https://api.cognitive.microsofttranslator.com',
            ],
            'deepl' => [
                'key' => null,
                'endpoint' => 'https://api-free.deepl.com/v2',
            ],
            'libretranslate' => [
                'url' => 'https://libretranslate.com',
                'key' => null,
            ],
            'mymemory' => [
                'email' => null,
                'key' => null,
            ],
        ];
    }

    private function providerTestSettings(array $validated): array
    {
        $settings = [
            'provider' => $validated['provider'],
        ];
        $validatedPaths = Arr::dot($validated);

        foreach ([
            'microsoft.region',
            'microsoft.endpoint',
            'deepl.endpoint',
            'libretranslate.url',
            'mymemory.email',
        ] as $path) {
            if (array_key_exists($path, $validatedPaths)) {
                data_set($settings, $path, data_get($validated, $path));
            }
        }

        foreach ($this->translationProviderSecretPaths() as $path) {
            $value = data_get($validated, $path);

            if (filled($value)) {
                data_set($settings, $path, $value);
            }
        }

        return $settings;
    }
}
