<?php

namespace Modules\BusinessShowcase\Services;

use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Collection;
use Modules\BusinessShowcase\Models\BusinessShowcaseEntry;

class BusinessShowcaseServiceCatalogService
{
    public function paginate(array $filters): LengthAwarePaginator
    {
        $selectedIds = array_values(array_unique(array_map('intval', $filters['ids'] ?? [])));
        $query = $this->publishedQuery()
            ->with('gallery')
            ->when($filters['search'] ?? null, function (Builder $query, string $search): void {
                $query->where(function (Builder $query) use ($search): void {
                    $query->where('title', 'like', "%{$search}%")
                        ->orWhere('short_description', 'like', "%{$search}%")
                        ->orWhere('content', 'like', "%{$search}%");
                });
            })
            ->when(isset($filters['featured']), fn (Builder $query): Builder => $query
                ->where('is_featured', (bool) $filters['featured']));

        if ($selectedIds !== []) {
            $orderCases = collect($selectedIds)
                ->map(fn (int $id, int $index): string => "WHEN ? THEN {$index}")
                ->implode(' ');
            $query->whereKey($selectedIds)
                ->orderByRaw("CASE id {$orderCases} ELSE ".count($selectedIds).' END', $selectedIds);
        } else {
            $query->orderByDesc('is_featured')
                ->orderBy('sort_order')
                ->latest('id');
        }

        return $query->paginate((int) ($filters['per_page'] ?? 12));
    }

    public function details(string $slug): BusinessShowcaseEntry
    {
        $service = $this->publishedQuery()
            ->with('gallery')
            ->where('slug', $slug)
            ->firstOrFail();

        $service->setAttribute('include_details', true);
        $service->setAttribute('whatsapp_url', $this->whatsappUrl($service));

        return $service;
    }

    public function related(BusinessShowcaseEntry $service, int $limit = 3): Collection
    {
        return $this->publishedQuery()
            ->with('gallery')
            ->whereKeyNot($service->getKey())
            ->orderByDesc('is_featured')
            ->orderBy('sort_order')
            ->latest('id')
            ->limit(min(max($limit, 1), 3))
            ->get();
    }

    public function seo(BusinessShowcaseEntry $service): array
    {
        $title = $service->meta_title ?: $service->title;
        $description = $service->meta_description ?: $service->short_description;
        $image = $service->featured_image ?: $service->gallery->first()?->url;
        $canonicalUrl = url("/services/{$service->slug}");

        return [
            'title' => $title,
            'description' => $description,
            'robots' => 'index,follow',
            'canonical_url' => $canonicalUrl,
            'og_type' => 'website',
            'og_title' => $title,
            'og_description' => $description,
            'og_image' => $image,
            'twitter_card' => $image ? 'summary_large_image' : 'summary',
        ];
    }

    private function publishedQuery(): Builder
    {
        return BusinessShowcaseEntry::query()
            ->ofType('services')
            ->where('status', 'published');
    }

    private function whatsappUrl(BusinessShowcaseEntry $service): ?string
    {
        $number = preg_replace('/\D+/', '', (string) site_settings(
            'site_settings.whatsapp_number',
            null,
            null,
            true
        ));

        if ($number === '') {
            return null;
        }

        $message = "Hello, I would like to discuss your {$service->title} service. ".url("/services/{$service->slug}");

        return "https://wa.me/{$number}?text=".rawurlencode($message);
    }
}
