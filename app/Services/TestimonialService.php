<?php

namespace App\Services;

use App\Models\Testimonial;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;

class TestimonialService
{
    private const PUBLIC_CACHE_PREFIX = 'public_testimonials:';

    private const PUBLIC_CACHE_VERSION_KEY = 'public_testimonials_version';

    public function paginate(array $filters): LengthAwarePaginator
    {
        return Testimonial::query()
            ->when($filters['search'] ?? null, function ($query, string $search): void {
                $query->where(function ($query) use ($search): void {
                    $query->where('name', 'like', "%{$search}%")
                        ->orWhere('designation', 'like', "%{$search}%")
                        ->orWhere('company', 'like', "%{$search}%")
                        ->orWhere('testimonial_text', 'like', "%{$search}%");
                });
            })
            ->when($filters['status'] ?? null, fn ($query, string $status) => $query->where('status', $status))
            ->when(isset($filters['featured']), fn ($query) => $query->where('is_featured', (bool) $filters['featured']))
            ->when($filters['rating'] ?? null, fn ($query, int|string $rating) => $query->where('rating', $rating))
            ->orderBy('sort_order')
            ->orderByDesc('id')
            ->paginate((int) ($filters['per_page'] ?? 15));
    }

    public function published(array $filters): Collection
    {
        $ids = array_values(array_unique(array_map('intval', $filters['ids'] ?? [])));
        $limit = min(max((int) ($filters['limit'] ?? 12), 1), 50);
        $featuredOnly = (bool) ($filters['featured_only'] ?? false);
        $version = (int) Cache::get(self::PUBLIC_CACHE_VERSION_KEY, 1);
        $cacheKey = self::PUBLIC_CACHE_PREFIX.$version.':'.md5(json_encode([$ids, $limit, $featuredOnly]));

        return Cache::remember($cacheKey, now()->addMinutes(5), fn () => Testimonial::query()
            ->where('status', Testimonial::STATUS_ACTIVE)
            ->when($featuredOnly, fn ($query) => $query->where('is_featured', true))
            ->when($ids !== [], fn ($query) => $query->whereIn('id', $ids))
            ->orderBy('sort_order')
            ->orderByDesc('id')
            ->limit($limit)
            ->get());
    }

    public function create(array $data, ?int $userId): Testimonial
    {
        $testimonial = DB::transaction(function () use ($data, $userId): Testimonial {
            if (! array_key_exists('sort_order', $data)) {
                $data['sort_order'] = ((int) Testimonial::query()
                    ->lockForUpdate()
                    ->max('sort_order')) + 1;
            }

            return Testimonial::query()->create([
                ...$data,
                'created_by' => $userId,
                'updated_by' => $userId,
            ]);
        });

        $this->clearPublicCache();

        return $testimonial;
    }

    public function update(Testimonial $testimonial, array $data, ?int $userId): Testimonial
    {
        $testimonial->update([...$data, 'updated_by' => $userId]);
        $this->clearPublicCache();

        return $testimonial->refresh();
    }

    public function updateStatus(Testimonial $testimonial, string $status, ?int $userId): Testimonial
    {
        return $this->update($testimonial, ['status' => $status], $userId);
    }

    public function updateFeatured(Testimonial $testimonial, bool $isFeatured, ?int $userId): Testimonial
    {
        return $this->update($testimonial, ['is_featured' => $isFeatured], $userId);
    }

    public function reorder(array $items, ?int $userId): void
    {
        DB::transaction(function () use ($items, $userId): void {
            foreach ($items as $item) {
                Testimonial::query()->whereKey($item['id'])->update([
                    'sort_order' => $item['sort_order'],
                    'updated_by' => $userId,
                    'updated_at' => now(),
                ]);
            }
        });

        $this->clearPublicCache();
    }

    public function delete(Testimonial $testimonial): void
    {
        $testimonial->delete();
        $this->clearPublicCache();
    }

    private function clearPublicCache(): void
    {
        $version = (int) Cache::get(self::PUBLIC_CACHE_VERSION_KEY, 1);
        Cache::forever(self::PUBLIC_CACHE_VERSION_KEY, $version + 1);
    }
}
