<?php

namespace Modules\CRM\Exports;

use App\Support\TimezoneDateTime;
use Generator;
use Illuminate\Database\Eloquent\Builder;
use Maatwebsite\Excel\Concerns\FromGenerator;
use Maatwebsite\Excel\Concerns\WithHeadings;

class CrmLeadsExport implements FromGenerator, WithHeadings
{
    public function __construct(
        private readonly Builder $query,
        private readonly array $columns,
        private readonly array $labels,
    ) {}

    public function headings(): array
    {
        return array_map(fn (string $column) => $this->labels[$column], $this->columns);
    }

    public function generator(): Generator
    {
        foreach ($this->query->lazyById(500) as $lead) {
            yield array_map(fn (string $column) => $this->value($lead, $column), $this->columns);
        }
    }

    private function value($lead, string $column): mixed
    {
        $value = match ($column) {
            'customer_code' => $lead->customer?->customer_code,
            'customer_name' => $lead->customer?->name,
            'assigned_to_name' => $lead->assignedStaff?->name,
            'assigned_to_email' => $lead->assignedStaff?->email,
            'phone' => $this->phoneValue($lead->phone),
            'tags' => implode(', ', (array) $lead->tags),
            'expected_closing_date' => $lead->expected_closing_date?->format('Y-m-d'),
            'follow_up_at', 'last_contacted_at', 'converted_at', 'lost_at', 'created_at' => $lead->{$column} ? TimezoneDateTime::forDisplay($lead->{$column}, business_timezone())->format('Y-m-d H:i:s') : null,
            default => $lead->{$column},
        };

        if (is_string($value) && preg_match('/^[=+\-@]/', ltrim($value)) === 1) {
            return "'{$value}";
        }

        return $value;
    }

    private function phoneValue(mixed $value): mixed
    {
        if (! is_string($value)) {
            return $value;
        }

        return preg_replace('/^\s*p\s*:\s*/i', '', $value) ?? $value;
    }
}
