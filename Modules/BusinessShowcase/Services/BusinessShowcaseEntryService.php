<?php

namespace Modules\BusinessShowcase\Services;

use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Modules\BusinessShowcase\Models\BusinessShowcaseEntry;

class BusinessShowcaseEntryService
{
    public function paginate(string $entryType, array $filters): LengthAwarePaginator
    {
        return BusinessShowcaseEntry::query()
            ->ofType($entryType)
            ->when($filters['search'] ?? null, function ($query, string $search): void {
                $query->where(fn ($query) => $query
                    ->where('title', 'like', "%{$search}%")
                    ->orWhere('slug', 'like', "%{$search}%")
                    ->orWhere('short_description', 'like', "%{$search}%"));
            })
            ->when($filters['status'] ?? null, fn ($query, string $status) => $query->where('status', $status))
            ->orderBy('sort_order')
            ->latest('id')
            ->paginate(min(max((int) ($filters['per_page'] ?? 15), 1), 100));
    }

    public function create(string $entryType, array $data): BusinessShowcaseEntry
    {
        return DB::transaction(function () use ($entryType, $data): BusinessShowcaseEntry {
            $data['entry_type'] = $entryType;
            $data = $this->normalizeClientData($entryType, $data);
            $data['slug'] = $this->uniqueSlug($entryType, $data['title']);
            $data['status'] ??= 'published';
            $data['sort_order'] ??= $this->nextSortOrder($entryType);
            $entry = BusinessShowcaseEntry::create($this->payload($data));
            $this->syncGallery($entry, $data);

            return $entry->fresh('gallery');
        });
    }

    public function update(BusinessShowcaseEntry $entry, array $data): BusinessShowcaseEntry
    {
        return DB::transaction(function () use ($entry, $data): BusinessShowcaseEntry {
            $data['entry_type'] = $entry->entry_type;
            $data = $this->normalizeClientData($entry->entry_type, $data);
            $data['slug'] = $entry->slug ?: $this->uniqueSlug($entry->entry_type, $data['title'], $entry->id);
            $entry->update($this->payload($data));
            $this->syncGallery($entry, $data);

            return $entry->fresh('gallery');
        });
    }

    public function delete(BusinessShowcaseEntry $entry): void
    {
        DB::transaction(function () use ($entry): void {
            $entry->gallery()->detach();
            $entry->delete();
        });
    }

    public function updateStatus(BusinessShowcaseEntry $entry, string $status): BusinessShowcaseEntry
    {
        $entry->update(['status' => $status]);

        return $entry->fresh('gallery');
    }

    private function payload(array $data): array
    {
        return Arr::only($data, [
            'entry_type', 'title', 'slug', 'short_description', 'content', 'featured_image',
            'website_url', 'started_at', 'completed_at', 'status', 'is_featured', 'sort_order',
            'meta_title', 'meta_description', 'extra_data',
        ]);
    }

    private function syncGallery(BusinessShowcaseEntry $entry, array $data): void
    {
        if (! array_key_exists('gallery_media_ids', $data)) {
            return;
        }

        $entry->gallery()->detach();
        foreach (array_values(array_unique($data['gallery_media_ids'])) as $index => $mediaId) {
            $entry->gallery()->attach($mediaId, [
                'collection' => 'gallery',
                'sort_order' => $index + 1,
            ]);
        }
    }

    private function uniqueSlug(string $entryType, string $value, ?int $ignoreId = null): string
    {
        $base = Str::slug($value) ?: Str::singular($entryType);
        $slug = $base;
        $suffix = 2;

        while (BusinessShowcaseEntry::withTrashed()
            ->where('entry_type', $entryType)
            ->where('slug', $slug)
            ->when($ignoreId, fn ($query) => $query->where('id', '!=', $ignoreId))
            ->exists()) {
            $slug = "{$base}-{$suffix}";
            $suffix++;
        }

        return $slug;
    }

    private function nextSortOrder(string $entryType): int
    {
        return ((int) BusinessShowcaseEntry::query()
            ->ofType($entryType)
            ->max('sort_order')) + 1;
    }

    private function normalizeClientData(string $entryType, array $data): array
    {
        if ($entryType !== 'clients') {
            return $data;
        }

        $extraData = is_array($data['extra_data'] ?? null) ? $data['extra_data'] : [];
        $relationship = Str::lower((string) (
            $extraData['relationship']
            ?? $extraData['relationship_type']
            ?? 'client'
        ));

        unset($extraData['relationship']);
        $extraData['relationship_type'] = in_array($relationship, ['client', 'partner'], true)
            ? $relationship
            : 'client';
        $data['extra_data'] = $extraData;

        return $data;
    }
}
