<?php

namespace App\Jobs;

use App\Models\Translation;
use App\Services\CacheManagementService;
use App\Services\MachineTranslationService;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Bus\Dispatchable;
use Illuminate\Queue\InteractsWithQueue;
use Illuminate\Queue\SerializesModels;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Str;

class AutoTranslateLanguageTranslations implements ShouldQueue
{
    use Dispatchable;
    use InteractsWithQueue;
    use Queueable;
    use SerializesModels;

    public int $tries = 2;

    public int $timeout = 180;

    public function __construct(
        private readonly string $targetLocale,
        private readonly string $sourceLocale,
        private readonly ?string $group = null,
        private readonly ?string $jobId = null,
    ) {}

    public function handle(MachineTranslationService $translator): void
    {
        $processed = 0;
        $saved = 0;

        try {
            if ($this->cancellationRequested()) {
                $this->markCancelled($processed, $saved);

                return;
            }

            if ($this->targetLocale === $this->sourceLocale || ! $translator->configured()) {
                $this->markStatus([
                    'status' => 'failed',
                    'message' => 'Auto translation could not start. Please check the source language and provider settings.',
                    'finished_at' => now()->toISOString(),
                ]);

                return;
            }

            $this->markStatus([
                'status' => 'running',
                'message' => 'Auto translation is in progress. You can keep this page open; it will refresh when finished.',
                'started_at' => now()->toISOString(),
                'updated_at' => now()->toISOString(),
            ]);

            $cancelled = false;

            Translation::query()
                ->select('id', 'group', 'key', 'value')
                ->where('locale', $this->sourceLocale)
                ->when($this->group, fn ($query) => $query->where('group', $this->group))
                ->orderBy('id')
                ->chunkById(50, function ($translations) use ($translator, &$processed, &$saved, &$cancelled) {
                    if ($this->cancellationRequested()) {
                        $cancelled = true;

                        return false;
                    }

                    $targetKeys = Translation::query()
                        ->where('locale', $this->targetLocale)
                        ->when($this->group, fn ($query) => $query->where('group', $this->group))
                        ->whereIn('key', $translations->pluck('key')->unique()->values()->all())
                        ->whereNotNull('value')
                        ->where('value', '!=', '')
                        ->get(['group', 'key'])
                        ->mapWithKeys(fn ($translation) => [$this->translationIdentity($translation->group, $translation->key) => true])
                        ->all();

                    $missingTranslations = $translations
                        ->reject(fn ($translation) => isset($targetKeys[$this->translationIdentity($translation->group, $translation->key)]))
                        ->values();

                    if ($missingTranslations->isEmpty()) {
                        return;
                    }

                    $sourceTexts = $missingTranslations
                        ->map(fn ($translation) => $this->sourceTranslationText($translation->key, $translation->value))
                        ->all();

                    $translatedTexts = $translator->translateBatch(
                        $sourceTexts,
                        $this->targetLocale,
                        $this->sourceLocale
                    );

                    if ($this->cancellationRequested()) {
                        $cancelled = true;

                        return false;
                    }

                    $timestamp = Carbon::now();
                    $rows = [];

                    foreach ($missingTranslations as $index => $translation) {
                        $sourceText = $sourceTexts[$index] ?? $this->sourceTranslationText($translation->key, $translation->value);

                        $rows[] = [
                            'locale' => $this->targetLocale,
                            'group' => $translation->group ?: 'shared',
                            'key' => $translation->key,
                            'value' => $translatedTexts[$index] ?? $sourceText,
                            'created_at' => $timestamp,
                            'updated_at' => $timestamp,
                        ];
                    }

                    Translation::upsert(
                        $rows,
                        ['locale', 'group', 'key'],
                        ['value', 'updated_at']
                    );

                    $processed += $missingTranslations->count();
                    $saved += count($rows);

                    if ($this->cancellationRequested()) {
                        $cancelled = true;

                        return false;
                    }

                    $this->markStatus([
                        'status' => 'running',
                        'processed' => $processed,
                        'saved' => $saved,
                        'message' => "Auto translation is in progress. {$processed} values processed.",
                        'updated_at' => now()->toISOString(),
                    ]);
                });

            if ($cancelled || $this->cancellationRequested()) {
                $this->forgetTargetTranslationCaches();
                $this->markCancelled($processed, $saved);

                return;
            }

            $this->forgetTargetTranslationCaches();

            $this->markStatus([
                'status' => 'completed',
                'processed' => $processed,
                'saved' => $saved,
                'message' => $saved > 0
                    ? "Auto translation completed. {$saved} values were translated."
                    : 'Auto translation completed. No empty values needed translation.',
                'finished_at' => now()->toISOString(),
            ]);
        } catch (\Throwable $exception) {
            if ($this->cancellationRequested()) {
                $this->forgetTargetTranslationCaches();
                $this->markCancelled($processed, $saved);

                return;
            }

            $this->markStatus([
                'status' => 'failed',
                'message' => $exception->getMessage() ?: 'Auto translation failed. Please check the provider settings and try again.',
                'finished_at' => now()->toISOString(),
            ]);

            throw $exception;
        }
    }

    public function failed(?\Throwable $exception): void
    {
        if ($this->cancellationRequested()) {
            $status = Cache::get(self::statusCacheKey((string) $this->jobId), []);
            $this->markCancelled(
                (int) ($status['processed'] ?? 0),
                (int) ($status['saved'] ?? 0)
            );

            return;
        }

        $this->markStatus([
            'status' => 'failed',
            'message' => $exception?->getMessage() ?: 'Auto translation failed. Please check the provider settings and try again.',
            'finished_at' => now()->toISOString(),
        ]);
    }

    public static function statusCacheKey(string $jobId): string
    {
        return "translations.auto_translate_job.{$jobId}";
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

    private function forgetTranslationCache(string $locale, string $group): void
    {
        Cache::forget($this->translationCacheKey($locale, $group));

        foreach (Cache::get($this->translationPrefixCacheIndexKey($locale, $group), []) as $prefix) {
            Cache::forget($this->translationCacheKey($locale, $group, $prefix));
        }

        Cache::forget($this->translationPrefixCacheIndexKey($locale, $group));
        CacheManagementService::touchTranslationsVersion();
    }

    private function translationIdentity(?string $group, string $key): string
    {
        return ($group ?: 'shared').':'.$key;
    }

    private function sourceTranslationText(string $key, ?string $value): string
    {
        $value = trim((string) $value);

        if ($value !== '') {
            return $value;
        }

        $keyLabel = str_contains($key, '.') ? Str::afterLast($key, '.') : $key;
        $label = Str::headline(str_replace(['_', '-'], ' ', $keyLabel));

        return $label !== '' ? $label : $key;
    }

    private function markStatus(array $status): void
    {
        if (! $this->jobId) {
            return;
        }

        $current = Cache::get(self::statusCacheKey($this->jobId), []);

        if (
            in_array($current['status'] ?? null, ['cancel_requested', 'cancelled'], true)
            && ($status['status'] ?? null) !== 'cancelled'
        ) {
            return;
        }

        Cache::put(
            self::statusCacheKey($this->jobId),
            array_merge($current, $status),
            now()->addHours(6)
        );
    }

    private function cancellationRequested(): bool
    {
        if (! $this->jobId) {
            return false;
        }

        return in_array(
            Cache::get(self::statusCacheKey($this->jobId), [])['status'] ?? null,
            ['cancel_requested', 'cancelled'],
            true
        );
    }

    private function markCancelled(int $processed, int $saved): void
    {
        $current = Cache::get(self::statusCacheKey((string) $this->jobId), []);
        $total = (int) ($current['total'] ?? 0);
        $remaining = max(0, $total - $processed);

        $this->markStatus([
            'status' => 'cancelled',
            'processed' => $processed,
            'saved' => $saved,
            'message' => "Auto translation stopped. {$processed} of {$total} processed; {$remaining} not processed.",
            'finished_at' => now()->toISOString(),
            'updated_at' => now()->toISOString(),
        ]);
    }

    private function forgetTargetTranslationCaches(): void
    {
        foreach ($this->group ? [$this->group] : ['backend', 'frontend', 'shared'] as $group) {
            $this->forgetTranslationCache($this->targetLocale, $group);
        }
    }
}
