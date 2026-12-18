<?php

namespace App\Services\Translations;

use App\Models\Translation;
use App\Services\CacheManagementService;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\File;

class TranslationFileSeeder
{
    private const GROUPS = [
        'backend',
        'frontend',
        'shared',
    ];

    public function seedFromBasePath(string $basePath): int
    {
        return $this->seedFromBasePaths([$basePath]);
    }

    public function seedFromBasePaths(array $basePaths): int
    {
        $insertedCount = 0;

        foreach ($basePaths as $basePath) {
            $basePath = (string) $basePath;

            if (! File::isDirectory($basePath)) {
                continue;
            }

            foreach (self::GROUPS as $group) {
                $insertedCount += $this->seedGroup($basePath, $group);
            }
        }

        if ($insertedCount > 0) {
            CacheManagementService::clearTranslationCaches();
        }

        return $insertedCount;
    }

    private function seedGroup(string $basePath, string $group): int
    {
        $groupPath = $basePath . DIRECTORY_SEPARATOR . $group;

        if (! File::isDirectory($groupPath)) {
            return 0;
        }

        $insertedCount = 0;

        foreach (File::files($groupPath) as $file) {
            if ($file->getExtension() !== 'json') {
                continue;
            }

            $locale = strtolower($file->getFilenameWithoutExtension());
            $translations = json_decode(File::get($file->getPathname()), true, 512, JSON_THROW_ON_ERROR);
            $rows = $this->rows($locale, $group, $translations);

            if ($rows === []) {
                continue;
            }

            $existingKeys = Translation::query()
                ->where('locale', $locale)
                ->where('group', $group)
                ->whereIn('key', array_column($rows, 'key'))
                ->pluck('key')
                ->all();

            $existingKeys = array_flip($existingKeys);
            $missingRows = array_values(array_filter(
                $rows,
                fn (array $row): bool => ! isset($existingKeys[$row['key']])
            ));

            foreach (array_chunk($missingRows, 500) as $chunk) {
                Translation::query()->insertOrIgnore($chunk);
                $insertedCount += count($chunk);
            }
        }

        return $insertedCount;
    }

    private function rows(string $locale, string $group, array $translations): array
    {
        $now = now();
        $rows = [];

        foreach (Arr::dot($translations) as $key => $value) {
            if (! is_scalar($value)) {
                continue;
            }

            $rows[(string) $key] = [
                'locale' => $locale,
                'group' => $group,
                'key' => (string) $key,
                'value' => (string) $value,
                'created_at' => $now,
                'updated_at' => $now,
            ];
        }

        return array_values($rows);
    }
}
