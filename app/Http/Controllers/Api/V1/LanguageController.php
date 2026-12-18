<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Jobs\AutoTranslateLanguageTranslations;
use App\Models\Language;
use App\Models\Translation;
use App\Services\CacheManagementService;
use App\Services\MachineTranslationService;
use App\Services\Queue\QueueAvailabilityService;
use App\Services\Queue\QueueDispatchService;
use App\Services\SiteSettingService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

class LanguageController extends Controller
{
    public function active()
    {
        return response()->json(
            Language::query()
                ->where('status', 1)
                ->orderBy('label')
                ->get(['code', 'label', 'rtl', 'is_default'])
        );
    }

    public function index()
    {
        return Language::orderBy('label')->get();
    }

    public function store(
        Request $request,
        MachineTranslationService $translator,
        QueueAvailabilityService $queueAvailability,
    ) {
        $request->validate([
            'code' => [
                'required',
                'string',
                'max:10',
                'regex:/^[A-Za-z0-9_-]+$/',
                Rule::unique('languages', 'code'),
            ],
            'label' => [
                'required',
                'string',
                'max:255',
                Rule::unique('languages', 'label'),
            ],
            'auto_translate' => ['nullable', 'boolean'],
        ], [
            'code.unique' => 'This language code is already added.',
            'label.unique' => 'This language is already added.',
        ]);

        if ($request->boolean('auto_translate') && ! $this->autoTranslateEnabled()) {
            return response()->json([
                'message' => 'Auto translation is disabled in Translation Settings.',
            ], 422);
        }

        if ($request->boolean('auto_translate') && ! $translator->configured()) {
            return response()->json([
                'message' => 'Set up and test a translation provider before using Auto Translate.',
            ], 422);
        }

        if ($request->boolean('auto_translate')) {
            $queueStatus = $queueAvailability->forFeature('translations', 'low');

            if (! ($queueStatus['can_queue'] ?? false)) {
                return response()->json([
                    'message' => $queueStatus['message'] ?? 'Background translation is not available.',
                ], 422);
            }
        }

        $sourceLocale = Language::query()
            ->where('is_default', true)
            ->value('code')
            ?: Language::query()->where('status', true)->orderBy('id')->value('code');

        $language = DB::transaction(function () use ($request) {
            if ($request->boolean('is_default')) {
                Language::query()->update(['is_default' => false]);
            }

            $language = Language::create($request->only(['code', 'label', 'status', 'rtl', 'is_default']));

            if ($language->is_default) {
                $this->syncAppLocale($language->code);
            }

            return $language;
        });

        if ($request->boolean('auto_translate') && $sourceLocale && $sourceLocale !== $language->code) {
            QueueDispatchService::dispatch(
                feature: 'translations',
                job: new AutoTranslateLanguageTranslations($language->code, $sourceLocale),
                createdBy: $request->user()?->id,
                allowSyncFallback: false,
            );
        }

        return response()->json($language);
    }

    private function autoTranslateEnabled(): bool
    {
        $settings = site_settings('translation_settings', [], null, true);

        return (bool) data_get(is_array($settings) ? $settings : [], 'auto_translate_enabled', true);
    }

    public function update(Request $request, $id)
    {
        $language = Language::findOrFail($id);
        $request->validate([
            'code' => [
                'required',
                'string',
                'max:10',
                'regex:/^[A-Za-z0-9_-]+$/',
                Rule::unique('languages', 'code')->ignore($id),
            ],
            'label' => [
                'required',
                'string',
                'max:255',
                Rule::unique('languages', 'label')->ignore($id),
            ],
        ], [
            'code.unique' => 'This language code is already added.',
            'label.unique' => 'This language is already added.',
        ]);

        if ((string) $request->input('code') !== $language->code) {
            return response()->json([
                'message' => 'Language cannot be changed after it is added.',
            ], 422);
        }

        if (
            $language->is_default
            && $request->has('is_default')
            && ! $request->boolean('is_default')
        ) {
            return response()->json([
                'message' => 'Set another language as default before changing this one.',
            ], 422);
        }

        if ($language->is_default && $request->has('status') && ! $request->boolean('status')) {
            return response()->json([
                'message' => 'The default language must remain active. Set another language as default first.',
            ], 422);
        }

        $language = DB::transaction(function () use ($request, $language, $id) {
            if ($request->boolean('is_default')) {
                Language::where('id', '!=', $id)->update(['is_default' => false]);
            }

            $language->update($request->only(['label', 'status', 'rtl', 'is_default']));

            if ($language->is_default) {
                $this->syncAppLocale($language->code);
            }

            return $language;
        });

        return response()->json($language);
    }

    // Update only Default status (and unset for all others)
    public function updateDefault(Request $request, $id)
    {
        $language = Language::findOrFail($id);
        $request->validate([
            'is_default' => 'required|boolean',
        ]);

        if ($language->is_default && ! $request->boolean('is_default')) {
            return response()->json([
                'message' => 'Choose another default language before changing this one.',
            ], 422);
        }

        $language = DB::transaction(function () use ($request, $language, $id) {
            if ($request->boolean('is_default')) {
                // Unset default for all others
                Language::where('id', '!=', $id)->update(['is_default' => false]);
                $language->status = true;
            }

            $language->is_default = $request->boolean('is_default');
            $language->save();

            if ($language->is_default) {
                $this->syncAppLocale($language->code);
            }

            return $language;
        });

        return response()->json($language);
    }

    public function destroy($id)
    {
        $language = Language::findOrFail($id);

        if ($language->is_default) {
            return response()->json([
                'message' => 'This is the default language. Set another language as default before deleting it.',
            ], 422);
        }

        $locale = $language->code;

        $deletedTranslations = DB::transaction(function () use ($language, $locale) {
            $deletedTranslations = Translation::query()
                ->where('locale', $locale)
                ->delete();

            $language->delete();

            return $deletedTranslations;
        });

        $this->forgetTranslationCache($locale);

        return response()->json([
            'success' => true,
            'deleted_translations' => $deletedTranslations,
        ]);
    }

    private function forgetTranslationCache(string $locale): void
    {
        foreach (['backend', 'frontend', 'shared'] as $group) {
            Cache::forget($this->translationCacheKey($locale, $group));

            foreach (Cache::get($this->translationPrefixCacheIndexKey($locale, $group), []) as $prefix) {
                Cache::forget($this->translationCacheKey($locale, $group, $prefix));
            }

            Cache::forget($this->translationPrefixCacheIndexKey($locale, $group));
        }

        CacheManagementService::touchTranslationsVersion();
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

    private function syncAppLocale(string $locale): void
    {
        config(['app.locale' => $locale]);
        app()->setLocale($locale);

        SiteSettingService::updateOrCreate('default_language', $locale);

        if (app()->configurationIsCached()) {
            Artisan::call('config:clear');
        }
    }
}
