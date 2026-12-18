<?php

namespace App\Services;

use App\Models\Faq;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;

class FaqService
{
    private const PUBLIC_CACHE_PREFIX = 'public_faqs:';

    private const PUBLIC_CACHE_VERSION_KEY = 'public_faqs_version';

    public function paginate(array $filters): LengthAwarePaginator
    {
        return Faq::query()
            ->whereNull('faqable_type')
            ->whereNull('faqable_id')
            ->when($filters['search'] ?? null, function ($query, string $search): void {
                $query->where(function ($query) use ($search): void {
                    $query->where('question', 'like', "%{$search}%")
                        ->orWhere('answer', 'like', "%{$search}%");
                });
            })
            ->when($filters['locale'] ?? null, fn ($query, string $locale) => $query->where('locale', $locale))
            ->when($filters['status'] ?? null, fn ($query, string $status) => $query->where('status', $status === 'active'))
            ->when(isset($filters['featured']), fn ($query) => $query->where('is_featured', (bool) $filters['featured']))
            ->orderBy('sort_order')
            ->orderByDesc('id')
            ->paginate((int) ($filters['per_page'] ?? 15));
    }

    public function published(array $filters): Collection
    {
        $ids = array_values(array_unique(array_map('intval', $filters['ids'] ?? [])));
        $limit = min(max((int) ($filters['limit'] ?? 12), 1), 50);
        $version = (int) Cache::get(self::PUBLIC_CACHE_VERSION_KEY, 1);
        $cacheKey = self::PUBLIC_CACHE_PREFIX.$version.':'.md5(json_encode([
            $ids,
            $limit,
            (bool) ($filters['featured_only'] ?? false),
            $filters['locale'] ?? null,
        ]));

        return Cache::remember($cacheKey, now()->addMinutes(5), fn () => Faq::query()
            ->whereNull('faqable_type')
            ->whereNull('faqable_id')
            ->where('status', true)
            ->when((bool) ($filters['featured_only'] ?? false), fn ($query) => $query->where('is_featured', true))
            ->when($ids !== [], fn ($query) => $query->whereIn('id', $ids))
            ->when($filters['locale'] ?? null, fn ($query, string $locale) => $query->where('locale', $locale))
            ->orderBy('sort_order')
            ->orderByDesc('id')
            ->limit($limit)
            ->get());
    }

    public function create(array $data, ?int $userId): Faq
    {
        $faq = DB::transaction(function () use ($data, $userId): Faq {
            if (! array_key_exists('sort_order', $data)) {
                $data['sort_order'] = ((int) Faq::query()
                    ->whereNull('faqable_type')
                    ->whereNull('faqable_id')
                    ->lockForUpdate()
                    ->max('sort_order')) + 1;
            }

            return Faq::query()->create($this->payload($data, $userId, true));
        });
        $this->clearPublicCache();

        return $faq;
    }

    public function update(Faq $faq, array $data, ?int $userId): Faq
    {
        $faq->update($this->payload($data, $userId, false));
        $this->clearPublicCache();

        return $faq->refresh();
    }

    public function updateStatus(Faq $faq, string $status, ?int $userId): Faq
    {
        $faq->update([
            'status' => $status === 'active',
            'updated_by' => $userId,
        ]);
        $this->clearPublicCache();

        return $faq->refresh();
    }

    public function delete(Faq $faq): void
    {
        $faq->delete();
        $this->clearPublicCache();
    }

    private function payload(array $data, ?int $userId, bool $creating): array
    {
        return [
            'module_key' => 'general',
            'category' => null,
            'locale' => strtolower(str_replace('_', '-', $data['locale'] ?? 'en')),
            'question' => trim($data['question']),
            'answer' => trim($data['answer']),
            'sort_order' => (int) ($data['sort_order'] ?? 0),
            'is_featured' => (bool) ($data['is_featured'] ?? false),
            'status' => $data['status'] === 'active',
            ...($creating ? ['created_by' => $userId] : []),
            'updated_by' => $userId,
        ];
    }

    private function clearPublicCache(): void
    {
        $version = (int) Cache::get(self::PUBLIC_CACHE_VERSION_KEY, 1);
        Cache::forever(self::PUBLIC_CACHE_VERSION_KEY, $version + 1);
    }
}
