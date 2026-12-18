<?php

namespace App\Exports;

use Maatwebsite\Excel\Concerns\FromArray;
use Maatwebsite\Excel\Concerns\ShouldAutoSize;
use Maatwebsite\Excel\Concerns\WithTitle;

class ProfitLossReportExport implements FromArray, ShouldAutoSize, WithTitle
{
    public function __construct(private readonly array $rows) {}

    public function array(): array
    {
        return array_map(
            fn (array $row): array => array_map([$this, 'safeValue'], $row),
            $this->rows,
        );
    }

    public function title(): string
    {
        return 'Profit and Loss';
    }

    private function safeValue(mixed $value): mixed
    {
        if (is_string($value) && preg_match('/^[=+\-@]/', ltrim($value)) === 1) {
            return "'{$value}";
        }

        return $value;
    }
}
