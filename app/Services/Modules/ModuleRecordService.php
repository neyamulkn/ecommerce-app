<?php

namespace App\Services\Modules;

use App\Models\User;
use App\Services\Proposal\ProposalItemCatalogService;
use Illuminate\Support\Collection;
use InvalidArgumentException;

class ModuleRecordService
{
    public function __construct(
        private readonly ModuleOptionService $relatedRecords,
        private readonly ProposalItemCatalogService $catalogs,
    ) {}

    public function options(
        string $moduleKey,
        string $resourceType,
        ?string $search = null,
        mixed $selectedId = null,
        int $limit = 20,
        ?User $viewer = null,
    ): Collection {
        if ($resourceType === 'catalog') {
            $normalizedModule = str_replace('_', '-', strtolower(trim($moduleKey)));
            $provider = $this->catalogs->providers()->first(
                fn (array $item): bool => str_replace('_', '-', strtolower($item['value'])) === $normalizedModule
            );

            if (! $provider) {
                throw new InvalidArgumentException("Record source [{$moduleKey}/catalog] is not configured.");
            }

            return $this->catalogs->options($provider['value'], $search, $selectedId, $limit);
        }

        return $this->relatedRecords->moduleRecordOptions(
            $moduleKey,
            $resourceType,
            $search,
            $selectedId,
            $limit,
            $viewer,
        );
    }

    public function option(string $moduleKey, string $resourceType, mixed $recordId, ?User $viewer = null): ?array
    {
        if ($resourceType === 'catalog') {
            return $this->options($moduleKey, $resourceType, selectedId: $recordId, limit: 5)->first();
        }

        return $this->relatedRecords->moduleRecordOption($moduleKey, $resourceType, $recordId, $viewer);
    }
}
