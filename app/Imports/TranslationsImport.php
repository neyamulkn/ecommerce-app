<?php

namespace App\Imports;

use App\Models\Language;
use App\Models\Translation;
use Illuminate\Support\Collection;
use Illuminate\Validation\ValidationException;
use Maatwebsite\Excel\Concerns\ToCollection;
use Maatwebsite\Excel\Concerns\WithChunkReading;
use Maatwebsite\Excel\Concerns\WithHeadingRow;

class TranslationsImport implements ToCollection, WithChunkReading, WithHeadingRow
{
    private const RESERVED_COLUMNS = ['key', 'value'];

    private ?array $languageCodes = null;

    private int $processedRows = 0;

    private array $result = ['created' => 0, 'updated' => 0, 'skipped' => 0];

    public function __construct(
        private ?string $locale = null,
        private string $duplicateStrategy = 'fill_empty',
    ) {}

    public function collection(Collection $rows): void
    {
        $preparedRows = $rows
            ->map(fn ($row) => $row instanceof Collection ? $row->toArray() : (array) $row)
            ->filter(fn (array $row) => trim((string) ($row['key'] ?? '')) !== '')
            ->values();

        $this->processedRows += $preparedRows->count();

        if ($this->processedRows > max(1, (int) config('import-export.translation_max_rows_per_import', 10000))) {
            throw ValidationException::withMessages([
                'file' => 'The translation file contains more rows than the configured import limit.',
            ]);
        }

        $keys = $preparedRows
            ->pluck('key')
            ->map(fn ($key) => trim((string) $key))
            ->unique()
            ->values();

        $existingTranslations = Translation::query()
            ->whereIn('key', $keys)
            ->get()
            ->keyBy(fn (Translation $translation) => $this->identity(
                $translation->locale,
                $translation->group,
                $translation->key
            ));
        $groupsByKey = $existingTranslations
            ->groupBy(fn (Translation $translation) => $translation->key)
            ->map(fn (Collection $translations) => $translations
                ->pluck('group')
                ->map(fn ($group) => $group ?: 'shared')
                ->unique()
                ->values()
                ->all());

        foreach ($preparedRows as $row) {
            $key = trim((string) $row['key']);
            $groups = $groupsByKey->get($key, []);

            if (empty($groups)) {
                $this->result['skipped']++;

                continue;
            }

            if ($this->locale) {
                $this->storeForGroups(
                    $existingTranslations,
                    $groups,
                    $this->locale,
                    $key,
                    $row[$this->locale] ?? $row['value'] ?? ''
                );

                continue;
            }

            foreach ($row as $column => $value) {
                $locale = strtolower(trim((string) $column));

                if (in_array($locale, self::RESERVED_COLUMNS, true) || ! in_array($locale, $this->languageCodes(), true)) {
                    continue;
                }

                $this->storeForGroups($existingTranslations, $groups, $locale, $key, $value);
            }
        }
    }

    public function chunkSize(): int
    {
        return max(50, min(1000, (int) config('import-export.rows_per_batch', 250)));
    }

    public function summary(): array
    {
        return ['processed_rows' => $this->processedRows, ...$this->result];
    }

    private function storeForGroups(
        Collection $existingTranslations,
        array $groups,
        string $locale,
        string $key,
        mixed $rawValue
    ): void {
        $value = trim($this->normalizedValue($rawValue));

        foreach ($groups as $group) {
            $this->storeTranslation(
                $existingTranslations,
                $locale,
                $group,
                $key,
                $value,
                $value !== ''
            );
        }
    }

    private function storeTranslation(
        Collection $existingTranslations,
        string $locale,
        string $group,
        string $key,
        string $value,
        bool $hasIncomingValue
    ): void {
        $identity = $this->identity($locale, $group, $key);
        $translation = $existingTranslations->get($identity);

        if (! $hasIncomingValue) {
            $this->result['skipped']++;

            return;
        }

        if (! $translation) {
            $translation = Translation::query()->create(compact('locale', 'group', 'key', 'value'));
            $existingTranslations->put($identity, $translation);
            $this->result['created']++;

            return;
        }

        $shouldUpdate = match ($this->duplicateStrategy) {
            'update' => $hasIncomingValue,
            'fill_empty' => trim((string) $translation->value) === '' && $hasIncomingValue,
            default => false,
        };

        if (! $shouldUpdate) {
            $this->result['skipped']++;

            return;
        }

        $translation->update(['value' => $value]);
        $this->result['updated']++;
    }

    private function identity(string $locale, ?string $group, string $key): string
    {
        return strtolower($locale).'|'.($group ?: 'shared').'|'.$key;
    }

    private function languageCodes(): array
    {
        if ($this->languageCodes !== null) {
            return $this->languageCodes;
        }

        return $this->languageCodes = Language::query()
            ->where('status', 1)
            ->pluck('code')
            ->map(fn ($code) => strtolower(trim((string) $code)))
            ->filter()
            ->values()
            ->all();
    }

    private function normalizedValue(mixed $value): string
    {
        return $value === null ? '' : (string) $value;
    }
}
