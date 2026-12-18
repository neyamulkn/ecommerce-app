<?php

namespace App\Services\Proposal;

use App\Models\InstalledPackage;
use App\Services\Modules\ModuleOptionService;
use App\Services\Packages\PackageStatusService;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Config;
use Illuminate\Support\Facades\Schema;

class ProposalItemCatalogService
{
    private ?Collection $cachedProviders = null;

    private ?Collection $cachedCatalogConfigs = null;

    private array $tableColumns = [];

    private array $tableExists = [];

    public function __construct(private readonly ModuleOptionService $modules) {}

    public function providers(): Collection
    {
        if ($this->cachedProviders !== null) {
            return $this->cachedProviders;
        }

        $enabled = $this->tableExists('installed_packages')
            ? app(PackageStatusService::class)->enabledSlugs(InstalledPackage::TYPE_MODULE)
            : [];

        return $this->cachedProviders = collect(Config::all())
            ->filter(fn ($config, string $module): bool => is_array($config)
                && is_array(data_get($config, 'selectable_records.catalog'))
                && ($module === 'crm' || in_array($module, $enabled, true)))
            ->map(fn (array $config, string $module): array => [
                'value' => $module,
                'label' => (string) (data_get($config, 'selectable_records.catalog.name')
                    ?? $config['name']
                    ?? str($module)->headline()),
            ])
            ->values();
    }

    public function availableProviders(): Collection
    {
        return $this->providers()->filter(function (array $provider): bool {
            $catalog = $this->catalogQuery($provider['value']);

            return $catalog !== null && $catalog['query']->exists();
        })->map(fn (array $provider): array => [
            ...$provider,
            'source_type' => (string) Config::get("{$provider['value']}.selectable_records.catalog.source_type", ''),
        ])->values();
    }

    public function contextModuleKey(?int $leadId): ?string
    {
        if (! $leadId) {
            return null;
        }

        $lead = $this->modules->findRelatedRecord('lead', $leadId);

        // interested_module may list several services ("wholesale,bulk_order"); use the first one with a catalog.
        foreach (explode(',', (string) data_get($lead, 'interested_module')) as $service) {
            if ($provider = $this->matchingProviderKey($service)) {
                return $provider;
            }
        }

        return null;
    }

    public function fulfilmentModuleKey(?int $leadId, iterable $items): string
    {
        $sourceTypes = collect($items)->pluck('source_type')->filter()->unique()->values();
        $configs = $this->catalogConfigs();
        $matched = $configs->filter(
            fn (array $config): bool => $sourceTypes->contains($config['source_type'] ?? null)
        );

        if ($sourceTypes->count() === 1 && $matched->count() === 1) {
            return (string) ($matched->first()['fulfilment_module_key'] ?? 'general');
        }

        if ($sourceTypes->isEmpty() && ($moduleKey = $this->contextModuleKey($leadId))) {
            return (string) ($configs->get($moduleKey)['fulfilment_module_key'] ?? 'general');
        }

        return 'general';
    }

    public function moduleKeyForSourceType(?string $sourceType): ?string
    {
        if (! $sourceType) {
            return null;
        }

        $config = $this->catalogConfigs()->first(
            fn (array $config): bool => ($config['source_type'] ?? null) === $sourceType
        );

        return $config ? (string) ($config['fulfilment_module_key'] ?? null) : null;
    }

    public function options(?string $moduleKey, ?string $search = null, mixed $selectedId = null, int $limit = 30): Collection
    {
        $moduleKey = $this->matchingProviderKey($moduleKey);
        $catalog = $moduleKey ? $this->catalogQuery($moduleKey) : null;

        if ($catalog === null) {
            return collect();
        }

        ['query' => $query, 'table' => $table, 'config' => $config] = $catalog;

        $searchColumns = $this->existingColumns($table, $config['search'] ?? []);
        $search = trim((string) $search);
        if ($search !== '' && $searchColumns !== []) {
            $query->where(function (Builder $query) use ($search, $searchColumns): void {
                foreach ($searchColumns as $index => $column) {
                    $query->{$index === 0 ? 'where' : 'orWhere'}($column, 'like', "%{$search}%");
                }
            });
        }
        if ($selectedId && $search === '') {
            $query->whereKey((int) $selectedId);
        }

        $columns = $this->existingColumns($table, [
            'id',
            ...($config['label'] ?? []),
            ...($config['description'] ?? []),
            ...($config['price'] ?? []),
            $config['currency'] ?? null,
            ...$this->urlColumns($config['url'] ?? null),
        ]);

        return $query->latest($table.'.id')
            ->limit(max(5, min($limit, 50)))
            ->get($columns)
            ->map(fn ($record): array => $this->formatOption($record, $moduleKey, $config))
            ->values();
    }

    private function catalogQuery(string $moduleKey): ?array
    {
        $config = Config::get("{$moduleKey}.selectable_records.catalog");
        $model = is_array($config) ? ($config['model'] ?? null) : null;

        if (! is_string($model) || ! class_exists($model)) {
            return null;
        }

        /** @var Builder $query */
        $query = $model::query();
        $table = $query->getModel()->getTable();
        if (! $this->tableExists($table)) {
            return null;
        }

        foreach ($config['where'] ?? [] as $column => $value) {
            if ($this->hasColumn($table, $column)) {
                $query->where($column, $value);
            }
        }

        return compact('query', 'table', 'config');
    }

    private function formatOption($record, string $moduleKey, array $config): array
    {
        $label = $this->firstFilled($record, $config['label'] ?? ['name', 'title']);
        $description = collect($config['description'] ?? [])
            ->map(fn (string $column): mixed => data_get($record, $column))
            ->filter(fn ($value): bool => filled($value))
            ->join(' · ');

        return [
            'value' => (string) $record->getKey(),
            'label' => $label ?: str($moduleKey)->headline().' #'.$record->getKey(),
            'description' => $description,
            'url' => $this->recordUrl($record, $config['url'] ?? null),
            'unit' => (string) ($config['unit'] ?? 'Item'),
            'unit_price' => $this->firstPositive($record, $config['price'] ?? []),
            'currency' => data_get($record, $config['currency'] ?? '') ?: null,
            'source_type' => (string) ($config['source_type'] ?? $moduleKey),
            'source_id' => $record->getKey(),
            'module_key' => $moduleKey,
        ];
    }

    private function matchingProviderKey(mixed $value): ?string
    {
        $needle = str_replace('_', '-', strtolower(trim((string) $value)));

        return $this->providers()->first(function (array $provider) use ($needle): bool {
            return str_replace('_', '-', strtolower($provider['value'])) === $needle;
        })['value'] ?? null;
    }

    private function catalogConfigs(): Collection
    {
        return $this->cachedCatalogConfigs ??= $this->providers()->mapWithKeys(
            fn (array $provider): array => [
                $provider['value'] => (array) Config::get("{$provider['value']}.selectable_records.catalog", []),
            ]
        );
    }

    private function existingColumns(string $table, array $columns): array
    {
        return collect($columns)->filter(fn ($column): bool => is_string($column) && $column !== '')
            ->unique()->filter(fn (string $column): bool => $this->hasColumn($table, $column))->values()->all();
    }

    private function hasColumn(string $table, string $column): bool
    {
        return in_array($column, $this->tableColumns($table), true);
    }

    private function tableColumns(string $table): array
    {
        if (! $this->tableExists($table)) {
            return [];
        }

        return $this->tableColumns[$table] ??= Schema::getColumnListing($table);
    }

    private function tableExists(string $table): bool
    {
        return $this->tableExists[$table] ??= Schema::hasTable($table);
    }

    private function urlColumns(mixed $template): array
    {
        if (! is_string($template) || $template === '') {
            return [];
        }

        preg_match_all('/\{([A-Za-z0-9_]+)\}/', $template, $matches);

        return $matches[1] ?? [];
    }

    private function recordUrl($record, mixed $template): ?string
    {
        if (! is_string($template) || $template === '') {
            return null;
        }

        return preg_replace_callback(
            '/\{([A-Za-z0-9_]+)\}/',
            fn (array $match): string => (string) ($match[1] === 'id'
                ? $record->getKey()
                : data_get($record, $match[1], '')),
            $template,
        );
    }

    private function firstFilled($record, array $columns): string
    {
        foreach ($columns as $column) {
            if (filled($value = data_get($record, $column))) {
                return (string) $value;
            }
        }

        return '';
    }

    private function firstPositive($record, array $columns): float
    {
        foreach ($columns as $column) {
            $value = (float) data_get($record, $column, 0);
            if ($value > 0) {
                return $value;
            }
        }

        return 0;
    }
}
