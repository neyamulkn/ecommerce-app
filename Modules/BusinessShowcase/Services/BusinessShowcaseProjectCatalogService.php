<?php

namespace Modules\BusinessShowcase\Services;

use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Collection;
use Modules\BusinessShowcase\Models\BusinessShowcaseEntry;

class BusinessShowcaseProjectCatalogService
{
    public function paginate(array $filters): LengthAwarePaginator
    {
        return $this->publishedQuery()
            ->with('gallery')
            ->when($filters['search'] ?? null, function (Builder $query, string $search): void {
                $query->where(function (Builder $query) use ($search): void {
                    $query->where('title', 'like', "%{$search}%")
                        ->orWhere('short_description', 'like', "%{$search}%")
                        ->orWhere('content', 'like', "%{$search}%");
                });
            })
            ->when(isset($filters['featured']), fn (Builder $query): Builder => $query
                ->where('is_featured', (bool) $filters['featured']))
            ->orderByDesc('is_featured')
            ->orderByDesc('completed_at')
            ->latest('id')
            ->paginate((int) ($filters['per_page'] ?? 12));
    }

    public function details(string $slug): BusinessShowcaseEntry
    {
        $project = $this->publishedQuery()
            ->with('gallery')
            ->where('slug', $slug)
            ->firstOrFail();

        $project->setAttribute('include_details', true);
        $project->setAttribute('whatsapp_url', $this->whatsappUrl($project));

        return $project;
    }

    public function related(BusinessShowcaseEntry $project, int $limit = 3): Collection
    {
        return $this->publishedQuery()
            ->with('gallery')
            ->whereKeyNot($project->getKey())
            ->orderByDesc('is_featured')
            ->orderByDesc('completed_at')
            ->latest('id')
            ->limit(min(max($limit, 1), 3))
            ->get();
    }

    public function seo(BusinessShowcaseEntry $project): array
    {
        $title = $project->meta_title ?: $project->title;
        $description = $project->meta_description ?: $project->short_description;
        $image = $project->featured_image ?: $project->gallery->first()?->url;
        $canonicalUrl = url("/projects/{$project->slug}");

        return [
            'title' => $title,
            'description' => $description,
            'robots' => 'index,follow',
            'canonical_url' => $canonicalUrl,
            'og_type' => 'article',
            'og_title' => $title,
            'og_description' => $description,
            'og_image' => $image,
            'twitter_card' => $image ? 'summary_large_image' : 'summary',
        ];
    }

    private function publishedQuery(): Builder
    {
        return BusinessShowcaseEntry::query()
            ->ofType('projects')
            ->where('status', 'published');
    }

    private function whatsappUrl(BusinessShowcaseEntry $project): ?string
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

        $message = "Hello, I would like to discuss a project similar to {$project->title}. ".url("/projects/{$project->slug}");

        return "https://wa.me/{$number}?text=".rawurlencode($message);
    }
}
