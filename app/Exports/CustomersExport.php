<?php

namespace App\Exports;

use App\Support\TimezoneDateTime;
use Generator;
use Illuminate\Database\Eloquent\Builder;
use Maatwebsite\Excel\Concerns\FromGenerator;
use Maatwebsite\Excel\Concerns\WithHeadings;

class CustomersExport implements FromGenerator, WithHeadings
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
        foreach ($this->query->lazyById(500) as $customer) {
            yield array_map(fn (string $column) => $this->value($customer, $column), $this->columns);
        }
    }

    private function value($customer, string $column): mixed
    {
        $value = match ($column) {
            'orders_count' => (int) ($customer->orders_count ?? 0),
            'date_of_birth' => $customer->{$column}?->format('Y-m-d'),
            'created_at', 'last_order_at' => $customer->{$column} ? TimezoneDateTime::forDisplay($customer->{$column}, business_timezone())->format('Y-m-d H:i:s') : null,
            default => $customer->{$column},
        };

        if (is_string($value) && preg_match('/^[=+\-@]/', ltrim($value)) === 1) {
            return "'{$value}";
        }

        return $value;
    }
}
