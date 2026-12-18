<?php

namespace App\Services\Seo;

use App\Contracts\Seo\SitemapProvider;
use Illuminate\Database\Query\Builder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

class ConfiguredSitemapProvider implements SitemapProvider
{
    private ?int $total = null;

    public function __construct(
        private readonly string $key,
        private readonly array $source,
    ) {
    }

    public function key(): string
    {
        return $this->key;
    }

    public function total(): int
    {
        if ($this->total !== null) {
            return $this->total;
        }

        if (! $this->isValid()) {
            return $this->total = 0;
        }

        return $this->total = count($this->staticEntries()) + $this->baseQuery()->count();
    }

    public function entries(int $page, int $perPage): iterable
    {
        if (! $this->isValid()) {
            return [];
        }

        $offset = max(0, ($page - 1) * $perPage);
        $entries = collect();
        $staticEntries = collect($this->staticEntries());

        if ($offset < $staticEntries->count()) {
            $entries = $staticEntries
                ->slice($offset, $perPage)
                ->map(fn (array $entry) => SitemapEntry::make(
                    $entry['path'],
                    $entry['lastmod'] ?? null,
                    $entry['changefreq'] ?? null,
                    isset($entry['priority']) ? (string) $entry['priority'] : null,
                ))
                ->values();

            $limit = $perPage - $entries->count();
            $offset = 0;
        } else {
            $limit = $perPage;
            $offset -= $staticEntries->count();
        }

        if ($limit <= 0) {
            return $entries;
        }

        $query = $this->baseQuery();
        $orderBy = $this->orderBy();

        if ($orderBy) {
            $query->orderBy($orderBy);
        }

        $rows = $query->skip($offset)
            ->take($limit)
            ->get($this->columns())
            ->map(fn ($row) => SitemapEntry::make(
                $this->path($row),
                $this->lastModified($row),
                $this->source['changefreq'] ?? 'weekly',
                (string) ($this->source['priority'] ?? '0.7'),
            ));

        return $entries->merge($rows);
    }

    private function isValid(): bool
    {
        $table = $this->table();

        return $table !== ''
            && $this->safeTable($table)
            && $this->pathTemplate() !== ''
            && Schema::hasTable($table)
            && collect($this->source['joins'] ?? [])
                ->every(fn ($join) => $this->validJoin($join));
    }

    private function baseQuery(): Builder
    {
        $query = DB::table($this->table());

        foreach ($this->source['joins'] ?? [] as $join) {
            [$table, $first, $operator, $second] = array_values($join);
            $query->join($table, $first, $operator, $second);
        }

        foreach ($this->source['where'] ?? [] as $condition) {
            if (! is_array($condition) || count($condition) < 3) {
                continue;
            }

            [$column, $operator, $value] = array_values($condition);

            if (! $this->existingColumn($column) || ! $this->safeOperator($operator)) {
                continue;
            }

            $query->where($column, $operator, $value);
        }

        foreach ($this->tables() as $table) {
            if ($this->safeTable($table) && Schema::hasColumn($table, 'deleted_at')) {
                $query->whereNull($table . '.deleted_at');
            }
        }

        return $query;
    }

    private function path(object $row): string
    {
        return preg_replace_callback('/\{([A-Za-z0-9_]+)\}/', function (array $matches) use ($row) {
            $value = data_get($row, $matches[1], '');

            return rawurlencode((string) $value);
        }, $this->pathTemplate());
    }

    private function columns(): array
    {
        $columns = collect($this->source['columns'] ?? ['id', 'slug', 'updated_at'])
            ->filter(fn ($column) => $this->validSelectColumn($column))
            ->unique()
            ->values();

        preg_match_all('/\{([A-Za-z0-9_]+)\}/', $this->pathTemplate(), $matches);

        $selectedNames = collect($columns)
            ->map(fn (string $column) => $this->selectedName($column));

        $lastmod = $this->source['lastmod'] ?? 'updated_at';

        if (! $selectedNames->contains($lastmod) && $this->validSelectColumn($lastmod)) {
            $columns->push($lastmod);
        }

        return $columns
            ->merge(collect($matches[1] ?? [])
                ->reject(fn (string $column) => $selectedNames->contains($column))
                ->filter(fn (string $column) => $this->existingColumn($column)))
            ->unique()
            ->values()
            ->all() ?: ['*'];
    }

    private function table(): string
    {
        return (string) ($this->source['table'] ?? '');
    }

    private function pathTemplate(): string
    {
        return (string) ($this->source['path'] ?? '');
    }

    private function orderBy(): ?string
    {
        $orderBy = (string) ($this->source['order_by'] ?? 'id');

        foreach ([$orderBy, 'id', 'slug', 'updated_at'] as $column) {
            if ($this->existingColumn($column)) {
                return $column;
            }
        }

        return null;
    }

    private function lastModified(object $row): mixed
    {
        $column = $this->source['lastmod'] ?? 'updated_at';

        return data_get($row, $column);
    }

    private function safeColumn(mixed $column): bool
    {
        return is_string($column) && preg_match('/^[A-Za-z0-9_]+(?:\.[A-Za-z0-9_]+)?$/', $column);
    }

    private function validJoin(mixed $join): bool
    {
        if (! is_array($join) || count($join) < 4) {
            return false;
        }

        [$table, $first, $operator, $second] = array_values($join);

        return $this->safeTable($table)
            && Schema::hasTable($table)
            && $this->existingColumn($first)
            && $this->safeOperator($operator)
            && $this->existingColumn($second);
    }

    private function validSelectColumn(mixed $column): bool
    {
        if (! is_string($column)) {
            return false;
        }

        [$name, $alias] = array_pad(preg_split('/\s+as\s+/i', trim($column), 2), 2, null);

        return $this->existingColumn($name)
            && ($alias === null || $this->safeName($alias));
    }

    private function selectedName(string $column): string
    {
        [$name, $alias] = array_pad(preg_split('/\s+as\s+/i', trim($column), 2), 2, null);

        return $alias ?: str($name)->afterLast('.')->toString();
    }

    private function tables(): array
    {
        return collect([$this->table()])
            ->merge(collect($this->source['joins'] ?? [])
                ->map(fn (array $join) => $join[0] ?? null))
            ->filter(fn ($table) => $this->safeTable($table))
            ->unique()
            ->values()
            ->all();
    }

    private function existingColumn(mixed $column): bool
    {
        if (! $this->safeColumn($column)) {
            return false;
        }

        $parts = explode('.', $column, 2);
        $table = count($parts) === 2 ? $parts[0] : $this->table();
        $name = count($parts) === 2 ? $parts[1] : $parts[0];

        return $this->safeTable($table) && Schema::hasColumn($table, $name);
    }

    private function safeTable(mixed $table): bool
    {
        return $this->safeName($table);
    }

    private function safeName(mixed $name): bool
    {
        return is_string($name) && preg_match('/^[A-Za-z0-9_]+$/', $name);
    }

    private function safeOperator(mixed $operator): bool
    {
        return is_string($operator)
            && in_array($operator, ['=', '!=', '<>', '<', '>', '<=', '>='], true);
    }

    private function staticEntries(): array
    {
        return collect($this->source['static_entries'] ?? [])
            ->filter(fn ($entry) => is_array($entry) && filled($entry['path'] ?? null))
            ->values()
            ->all();
    }
}
