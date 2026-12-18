<?php

namespace Modules\BusinessShowcase\Services;

use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Database\Eloquent\Builder;
use Modules\BusinessShowcase\Models\BusinessShowcaseEntry;

class BusinessShowcaseClientCatalogService
{
    public function paginate(array $filters): LengthAwarePaginator
    {
        return BusinessShowcaseEntry::query()
            ->ofType('clients')
            ->where('status', 'published')
            ->when($filters['search'] ?? null, function (Builder $query, string $search): void {
                $query->where(function (Builder $searchQuery) use ($search): void {
                    $searchQuery->where('title', 'like', "%{$search}%")
                        ->orWhere('short_description', 'like', "%{$search}%")
                        ->orWhere('extra_data->industry', 'like', "%{$search}%");
                });
            })
            ->when(
                $filters['relationship'] ?? null,
                fn (Builder $query, string $relationship): Builder => $this->relationshipFilter($query, $relationship)
            )
            ->when(
                (bool) ($filters['featured_only'] ?? false),
                fn (Builder $query): Builder => $query->where('is_featured', true)
            )
            ->orderByDesc('is_featured')
            ->orderBy('sort_order')
            ->orderBy('title')
            ->paginate((int) ($filters['per_page'] ?? $filters['limit'] ?? 12));
    }

    public function relationshipCounts(): array
    {
        $query = BusinessShowcaseEntry::query()
            ->ofType('clients')
            ->where('status', 'published');

        return [
            'client' => $this->relationshipFilter(clone $query, 'client')->count(),
            'partner' => $this->relationshipFilter(clone $query, 'partner')->count(),
        ];
    }

    private function relationshipFilter(Builder $query, string $relationship): Builder
    {
        return $query->where(function (Builder $relationshipQuery) use ($relationship): void {
            $relationshipQuery
                ->whereIn('extra_data->relationship', [$relationship, ucfirst($relationship)])
                ->orWhere(function (Builder $canonicalQuery) use ($relationship): void {
                    $canonicalQuery
                        ->whereNull('extra_data->relationship')
                        ->whereIn('extra_data->relationship_type', [$relationship, ucfirst($relationship)]);
                });
        });
    }
}
