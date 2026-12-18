<?php

namespace App\Services\Modules;

use App\Models\Customer;
use App\Models\InstalledPackage;
use App\Models\Invoice;
use App\Models\User;
use App\Services\Packages\PackageStatusService;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Config;
use Illuminate\Support\Facades\Schema;
use InvalidArgumentException;

class ModuleOptionService
{
    private ?array $cachedRelatedRecordConfigs = null;

    private array $tableColumns = [];

    private array $tableExists = [];

    /*
    |--------------------------------------------------------------------------
    | Custom Modules
    |--------------------------------------------------------------------------
    |
    | Use this for app-level modules that are not installed-module packages.
    | selectable_records follows the same shape as module Config/config.php.
    |
    */
    private function customModules(): array
    {
        return [
            [
                'value' => 'invoice',
                'label' => 'Invoice',
                'selectable_records' => [
                    'invoice' => [
                        'name' => 'Invoice',
                        'model' => Invoice::class,
                        'related_key' => 'invoice',
                        'related_type' => 'invoice',
                        'url' => '/admin/invoices/{id}',
                        'search' => ['invoice_no', 'billing_name', 'billing_email', 'billing_phone'],
                        'label' => ['invoice_no'],
                        'description' => ['billing_name'],
                    ],
                ],
            ],
            [
                'value' => 'customer',
                'label' => 'Customer',
                'selectable_records' => [
                    'customer' => [
                        'name' => 'Customer',
                        'model' => Customer::class,
                        'related_key' => 'customer',
                        'related_type' => 'customer',
                        'url' => '/admin/customers/{id}/profile',
                        'search' => ['customer_code', 'name', 'company_name', 'email', 'phone'],
                        'label' => ['name', 'company_name'],
                        'description' => ['customer_code', 'email'],
                    ],
                ],
            ],
        ];
    }

    /*
    |--------------------------------------------------------------------------
    | Module Select Options
    |--------------------------------------------------------------------------
    |
    | Used by ModuleSelect.jsx when a form needs a normal module dropdown.
    |
    */
    public function activeOptions(): Collection
    {
        return InstalledPackage::query()
            ->modules()
            ->whereIn('slug', app(PackageStatusService::class)->enabledSlugs(InstalledPackage::TYPE_MODULE))
            ->orderBy('name')
            ->get(['slug', 'name'])
            ->toBase()
            ->map(fn (InstalledPackage $module): array => [
                'value' => $module->slug,
                'label' => $module->name ?: str_replace(['-', '_'], ' ', $module->slug),
            ])
            ->reject(fn (array $item): bool => config("{$item['value']}.hide_from_module_list", true) === false) // hide module
            ->merge($this->customModules()) // add custom module
            ->unique('value')
            ->values();
    }

    /*
    |--------------------------------------------------------------------------
    | Related Record Select Options
    |--------------------------------------------------------------------------
    |
    | Used by RelatedRecordSelect.jsx to list available related record types.
    | Example values: lead, customer, order.
    |
    */
    public function recordSources(): Collection
    {
        return collect($this->relatedRecordConfigs())
            ->map(fn (array $config, string $type): array => [
                'value' => $type,
                'label' => $config['name'] ?? $this->labelFromKey($type),
                'module_key' => $config['module'] ?? null,
                'resource_type' => $config['resource_type'] ?? null,
                'related_type' => $config['related_type'] ?? $type,
                'is_financial_source' => (bool) ($config['financial_source'] ?? false),
            ])
            ->values();
    }

    /**
     * How an accepted quotation is fulfilled. Ecommerce has one path: a direct invoice.
     */
    public function quotationFulfilmentModuleKeys(): array
    {
        return ['general'];
    }

    /*
    |--------------------------------------------------------------------------
    | Search Related Records
    |--------------------------------------------------------------------------
    |
    | Used internally by the canonical module-record API.
    | Returns the shared option shape: value, label, description, url, meta.
    |
    */
    public function relatedRecordOptions(string $type, ?string $search = null, mixed $selectedId = null, int $limit = 20, ?User $viewer = null): Collection
    {
        $config = $this->relatedRecordConfigs()[$type] ?? null;

        if (! $config) {
            throw new InvalidArgumentException("Related record type [{$type}] is not configured.");
        }

        $model = $config['model'] ?? null;

        if (! is_string($model) || ! class_exists($model)) {
            return collect();
        }

        /** @var Builder $query */
        $query = $model::query();
        $table = $query->getModel()->getTable();

        if (! $this->tableExists($table)) {
            return collect();
        }

        foreach ($config['where'] ?? [] as $column => $value) {
            if ($this->hasColumn($table, $column)) {
                $query->where($column, $value);
            }
        }

        $this->scopeRecordsToViewer($query, $type, $viewer);

        $this->applyRelatedRecordSearch($query, $table, $config, $search, $selectedId);

        if ($this->hasColumn($table, 'id')) {
            $query->latest('id');
        }

        return $query
            ->limit(max(5, min($limit, 50)))
            ->get($this->relatedRecordColumns($table, $config))
            ->map(fn ($record): array => $this->formatRelatedRecord($record, $type, $config))
            ->values();
    }

    public function moduleRecordOptions(
        string $moduleKey,
        string $resourceType,
        ?string $search = null,
        mixed $selectedId = null,
        int $limit = 20,
        ?User $viewer = null,
    ): Collection {
        $type = $this->relatedRecordTypeForModule($moduleKey, $resourceType);

        if (! $type) {
            throw new InvalidArgumentException(
                "Record source [{$moduleKey}/{$resourceType}] is not configured."
            );
        }

        return $this->relatedRecordOptions($type, $search, $selectedId, $limit, $viewer);
    }

    public function moduleRecordOption(string $moduleKey, string $resourceType, mixed $recordId, ?User $viewer = null): ?array
    {
        $type = $this->relatedRecordTypeForModule($moduleKey, $resourceType);

        return $type ? $this->relatedRecordOption($type, $recordId, $viewer) : null;
    }

    /*
    |--------------------------------------------------------------------------
    | Store Alias For Tasks / Notes / Documents
    |--------------------------------------------------------------------------
    |
    | We store stable aliases like ecommerce_order, not PHP class names.
    |
    */
    public function relatedRecordMorphType(string $type): ?string
    {
        $config = $this->relatedRecordConfigs()[$type] ?? null;

        return is_array($config)
            ? (string) ($config['related_type'] ?? $type)
            : null;
    }

    public function hasRelatedRecordType(string $relatedType): bool
    {
        return $relatedType !== '' && $this->relatedRecordTypeFromAlias($relatedType) !== null;
    }

    public function hasRecordSource(string $moduleKey, string $resourceType): bool
    {
        return $this->relatedRecordTypeForModule($moduleKey, $resourceType) !== null;
    }

    /*
    |--------------------------------------------------------------------------
    | Format Already Loaded Related Model
    |--------------------------------------------------------------------------
    |
    | Useful when another resource already loaded the model and only needs the
    | standard display shape.
    |
    */
    public function relatedRecordOptionFromModel(mixed $record, ?string $type = null): ?array
    {
        if (! $record) {
            return null;
        }

        $config = $type
            ? ($this->relatedRecordConfigs()[$type] ?? null)
            : $this->relatedRecordConfigForModel($record);

        if (! $config) {
            return null;
        }

        return $this->formatRelatedRecord($record, $type ?: ($config['type'] ?? ''), $config);
    }

    /*
    |--------------------------------------------------------------------------
    | Resolve Related Record By Alias + ID
    |--------------------------------------------------------------------------
    |
    | Resolves persisted polymorphic aliases used by tasks and finance records.
    |
    */
    public function relatedRecordOption(string $relatedType, mixed $relatedId, ?User $viewer = null): ?array
    {
        if ($relatedType === '' || ! $relatedId) {
            return null;
        }

        $type = $this->relatedRecordTypeFromAlias($relatedType);
        $config = $type ? ($this->relatedRecordConfigs()[$type] ?? null) : null;
        $model = $config['model'] ?? null;

        if (! is_array($config) || ! is_string($model) || ! class_exists($model)) {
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

        $this->scopeRecordsToViewer($query, $type, $viewer);

        $record = $query->find($relatedId);

        return $record ? $this->formatRelatedRecord($record, $type, $config) : null;
    }

    public function findRelatedRecord(string $relatedType, mixed $relatedId, ?User $viewer = null): ?Model
    {
        if ($relatedType === '' || ! $relatedId) {
            return null;
        }

        $type = isset($this->relatedRecordConfigs()[$relatedType])
            ? $relatedType
            : $this->relatedRecordTypeFromAlias($relatedType);
        $config = $type ? ($this->relatedRecordConfigs()[$type] ?? null) : null;
        $model = $config['model'] ?? null;

        if (! is_array($config) || ! is_string($model) || ! class_exists($model)) {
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

        $this->scopeRecordsToViewer($query, $type, $viewer);

        return $query->find($relatedId);
    }

    /*
    |--------------------------------------------------------------------------
    | Config Loader
    |--------------------------------------------------------------------------
    |
    | Merges custom related records with installed module configs.
    | Modules register their available sources through selectable_records.
    |
    */
    private function relatedRecordConfigs(): array
    {
        if ($this->cachedRelatedRecordConfigs !== null) {
            return $this->cachedRelatedRecordConfigs;
        }

        $customRelatedRecords = collect($this->customModules())
            ->flatMap(fn (array $module): array => $this->relatedConfigsForModule(
                $module['value'],
                $module['selectable_records'] ?? [],
            ));
        $enabledModules = $this->tableExists('installed_packages')
            ? app(PackageStatusService::class)->enabledSlugs(InstalledPackage::TYPE_MODULE)
            : [];

        $moduleRelatedRecords = collect(Config::all())
            ->filter(fn ($config, string $module): bool => is_array($config)
                && isset($config['selectable_records'])
                && in_array($module, $enabledModules, true))
            ->flatMap(fn (array $config, string $module): array => $this->relatedConfigsForModule(
                $module,
                $config['selectable_records'],
            ));

        return $this->cachedRelatedRecordConfigs = collect($customRelatedRecords)
            ->merge($moduleRelatedRecords)
            ->all();
    }

    private function relatedConfigsForModule(string $module, array $sources): array
    {
        return collect($sources)
            ->reject(fn (array $config, string $resourceType): bool => $resourceType === 'catalog')
            ->mapWithKeys(function (array $config, string $resourceType) use ($module): array {
                $type = (string) ($config['related_key'] ?? "{$module}_{$resourceType}");

                return [$type => [
                    'module' => $module,
                    'resource_type' => $resourceType,
                    ...$config,
                ]];
            })
            ->all();
    }

    private function relatedRecordTypeForModule(string $moduleKey, string $resourceType): ?string
    {
        $normalizedModule = str_replace('_', '-', strtolower($moduleKey));

        return collect($this->relatedRecordConfigs())
            ->map(fn (array $config, string $type): array => ['type' => $type, ...$config])
            ->first(function (array $config) use ($normalizedModule, $resourceType): bool {
                $configuredModule = str_replace(
                    '_',
                    '-',
                    strtolower((string) ($config['module'] ?? $config['module_key'] ?? '')),
                );

                return $configuredModule === $normalizedModule
                    && ($config['resource_type'] ?? null) === $resourceType;
            })['type'] ?? null;
    }

    /*
    |--------------------------------------------------------------------------
    | Alias To Type
    |--------------------------------------------------------------------------
    |
    | Converts saved DB values like ecommerce_order back to config keys.
    |
    */
    private function relatedRecordTypeFromAlias(string $relatedType): ?string
    {
        return collect($this->relatedRecordConfigs())
            ->map(fn (array $config, string $type): array => ['type' => $type, ...$config])
            ->first(fn (array $config): bool => in_array($relatedType, [
                $config['type'] ?? null,
                $config['related_type'] ?? null,
                $config['model'] ?? null,
            ], true))['type'] ?? null;
    }

    /*
    |--------------------------------------------------------------------------
    | Query Helpers
    |--------------------------------------------------------------------------
    */
    private function applyRelatedRecordSearch(Builder $query, string $table, array $config, ?string $search, mixed $selectedId): void
    {
        $search = trim((string) $search);
        $selectedId = $selectedId ? (int) $selectedId : null;
        $searchColumns = $this->existingColumns($table, $config['search'] ?? []);

        if ($search === '' && ! $selectedId) {
            return;
        }

        $query->where(function (Builder $query) use ($search, $selectedId, $searchColumns): void {
            if ($search !== '' && $searchColumns !== []) {
                $query->where(function (Builder $query) use ($search, $searchColumns): void {
                    foreach ($searchColumns as $index => $column) {
                        $method = $index === 0 ? 'where' : 'orWhere';
                        $query->{$method}($column, 'like', "%{$search}%");
                    }
                    if ($query->getModel() instanceof Invoice) {
                        $query->orWhereHas('customer', fn (Builder $customer) => $customer->where(function (Builder $fields) use ($search): void {
                            $fields->where('name', 'like', "%{$search}%")
                                ->orWhere('company_name', 'like', "%{$search}%")
                                ->orWhere('customer_code', 'like', "%{$search}%")
                                ->orWhere('phone', 'like', "%{$search}%")
                                ->orWhere('email', 'like', "%{$search}%");
                        }));
                    }
                });
            }

            if ($selectedId) {
                $search === ''
                    ? $query->whereKey($selectedId)
                    : $query->orWhereKey($selectedId);
            }
        });
    }

    private function scopeRecordsToViewer(Builder $query, string $type, ?User $viewer): void
    {
        if ($viewer && $type === 'invoice') {
            $viewer->hasPermission('invoices') ? $query->visibleTo($viewer) : $query->whereRaw('1 = 0');

            return;
        }
        if (! $viewer || ! in_array($type, ['customer', 'lead'], true)) {
            return;
        }

        $basePermission = $type === 'customer' ? 'customers' : 'crm-leads';
        $viewAllPermission = $type === 'customer' ? 'customers-view-all' : 'crm-leads-view-all';

        if (! $viewer->hasPermission($basePermission)) {
            $query->whereRaw('1 = 0');

            return;
        }

        if ($viewer->isSuperAdmin() || $viewer->hasPermission($viewAllPermission)) {
            return;
        }

        $query->where(function (Builder $query) use ($viewer): void {
            $query->where('assigned_to', $viewer->id)
                ->orWhere('created_by', $viewer->id);
        });
    }

    /*
    |--------------------------------------------------------------------------
    | Response Formatter
    |--------------------------------------------------------------------------
    |
    | Keeps all related record responses consistent across select fields,
    | table links, detail views, documents, notes, and follow-ups.
    |
    */
    private function formatRelatedRecord($record, string $type, array $config): array
    {
        $label = $this->firstFilledValue($record, $config['label'] ?? ['name', 'title']);
        $description = collect($config['description'] ?? [])
            ->map(fn (string $column): mixed => data_get($record, $column))
            ->filter(fn ($value): bool => filled($value))
            ->join(' - ');
        $financial = null;
        if ($record instanceof Invoice) {
            $status = $record->status;
            $customerName = $record->billing_name;
            $financial = [
                'customer_name' => $customerName,
                'currency' => $record->currency,
                'total' => (float) $record->total,
                'paid' => (float) $record->paid_amount,
                'due' => in_array($status, ['cancelled', 'void'], true) ? 0 : (float) $record->due_amount,
                'status' => $status,
            ];
            $label = $record->invoice_no ?: $label;
            $description = collect([
                $customerName,
                number_format($financial['total'], 2, '.', ',').' '.$financial['currency'],
                filled($status) ? str($status)->replace('_', ' ')->title()->toString() : null,
            ])->filter()->join(' · ');
        }

        return [
            'value' => (string) $record->getKey(),
            'label' => $label ?: $this->labelFromKey($type).' #'.$record->getKey(),
            'description' => $description,
            'url' => $this->relatedRecordUrl($record, $config),
            'meta' => [
                'module' => $config['module'] ?? null,
                'type' => $type,
                'related_type' => $config['related_type'] ?? $type,
                ...($financial ? ['financial' => $financial] : []),
            ],
        ];
    }

    /*
    |--------------------------------------------------------------------------
    | Safe Column Helpers
    |--------------------------------------------------------------------------
    |
    | Config can include columns that do not exist in older installs.
    | These helpers prevent SQL errors during upgrades/module changes.
    |
    */
    private function relatedRecordColumns(string $table, array $config): array
    {
        $model = $config['model'] ?? null;
        $financialColumns = is_string($model) && is_a($model, Invoice::class, true)
            ? ['invoice_no', 'billing_name', 'currency', 'total', 'paid_amount', 'due_amount', 'status'] : [];

        return $this->existingColumns($table, [
            'id',
            ...$financialColumns,
            ...((array) ($config['search'] ?? [])),
            ...((array) ($config['label'] ?? [])),
            ...((array) ($config['description'] ?? [])),
            ...array_keys($config['where'] ?? []),
        ]);
    }

    private function existingColumns(string $table, array $columns): array
    {
        return collect($columns)
            ->unique()
            ->filter(fn (string $column): bool => $this->hasColumn($table, $column))
            ->values()
            ->all();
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

    /*
    |--------------------------------------------------------------------------
    | Model Matching
    |--------------------------------------------------------------------------
    |
    | Finds the related-record config for an already loaded model instance.
    |
    */
    private function relatedRecordConfigForModel(mixed $record): ?array
    {
        $recordClass = get_class($record);
        $moduleKey = data_get($record, 'module_key');

        return collect($this->relatedRecordConfigs())
            ->map(fn (array $config, string $type): array => ['type' => $type, ...$config])
            ->first(function (array $config) use ($record, $recordClass, $moduleKey): bool {
                $model = $config['model'] ?? null;

                if (! is_string($model) || ! class_exists($model)) {
                    return false;
                }

                if (! is_a($recordClass, $model, true) && ! is_a($model, $recordClass, true)) {
                    return false;
                }

                foreach ($config['where'] ?? [] as $column => $value) {
                    if ((string) data_get($record, $column) !== (string) $value) {
                        return false;
                    }
                }

                return ! empty($moduleKey) || empty($config['where']);
            });
    }

    /*
    |--------------------------------------------------------------------------
    | URL / Label Helpers
    |--------------------------------------------------------------------------
    */
    private function relatedRecordUrl(mixed $record, array $config): string
    {
        $pattern = $config['url'] ?? $config['route'] ?? null;

        if (! is_string($pattern) || $pattern === '') {
            return '';
        }

        return str_replace(
            ['{id}', ':id'],
            (string) $record->getKey(),
            $pattern
        );
    }

    private function firstFilledValue($record, array $columns): string
    {
        foreach ($columns as $column) {
            $value = data_get($record, $column);

            if (filled($value)) {
                return (string) $value;
            }
        }

        return '';
    }

    private function labelFromKey(string $key): string
    {
        return str($key)->replace(['-', '_'], ' ')->title()->toString();
    }
}
