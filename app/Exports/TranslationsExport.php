<?php

namespace App\Exports;

use App\Models\Translation;
use Generator;
use Maatwebsite\Excel\Concerns\FromGenerator;
use Maatwebsite\Excel\Concerns\WithHeadings;

class TranslationsExport implements FromGenerator, WithHeadings
{
    public function __construct(
        private readonly ?string $locale,
        private readonly ?string $type,
        private readonly array $languageCodes,
    ) {}

    public function headings(): array
    {
        return array_merge(['key'], $this->languageCodes);
    }

    public function generator(): Generator
    {
        $keyQuery = Translation::query()
            ->select('key')
            ->groupBy('key')
            ->orderBy('key');

        if (in_array($this->type, ['translated', 'not_translated'], true) && count($this->languageCodes) > 0) {
            if ($this->locale) {
                $existsCallback = function ($query) {
                    $query->selectRaw('1')
                        ->from('translations as translated_translations')
                        ->whereColumn('translated_translations.key', 'translations.key')
                        ->where('translated_translations.locale', $this->locale)
                        ->whereNotNull('translated_translations.value')
                        ->where('translated_translations.value', '!=', '');
                };

                $this->type === 'translated'
                    ? $keyQuery->whereExists($existsCallback)
                    : $keyQuery->whereNotExists($existsCallback);
            } else {
                $placeholders = implode(',', array_fill(0, count($this->languageCodes), '?'));
                $translatedCount = "COUNT(DISTINCT CASE WHEN locale IN ({$placeholders}) AND value IS NOT NULL AND value != '' THEN locale END)";
                $operator = $this->type === 'translated' ? '=' : '<';

                $keyQuery->havingRaw(
                    "{$translatedCount} {$operator} ?",
                    array_merge($this->languageCodes, [count($this->languageCodes)])
                );
            }
        }

        foreach ($keyQuery->lazy(500)->chunk(500) as $keys) {
            $translationRows = Translation::query()
                ->select(
                    'translations.group',
                    'translations.key',
                    'translations.locale',
                    'translations.value'
                )
                ->when(count($this->languageCodes) > 0, function ($query) {
                    $query->whereIn('translations.locale', $this->languageCodes);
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

                yield array_merge(
                    [$rowKey],
                    array_map(fn ($code) => $values[$code] ?? '', $this->languageCodes)
                );
            }
        }
    }
}
