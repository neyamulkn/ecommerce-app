<?php

namespace App\Services;

use App\Models\Location;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

class LocationService
{
    public function paginate(array $filters): LengthAwarePaginator
    {
        $module = $filters['module'] ?? null;

        return Location::query()
            ->with('parent:id,name,parent_id,type')
            ->withCount([
                'children' => function ($query) use ($module): void {
                    $query->when($module, function ($query, string $module): void {
                        $query->where(function ($query) use ($module): void {
                            $query->whereNull('supported_modules')
                                ->orWhereJsonContains('supported_modules', $module);
                        });
                    });
                },
            ])
            ->when($filters['search'] ?? null, function ($query, string $search): void {
                $query->where(function ($query) use ($search): void {
                    $query->where('name', 'like', "%{$search}%")
                        ->orWhere('country_code', 'like', "%{$search}%");
                });
            })
            ->when($filters['parent_id'] ?? null, fn ($query, int|string $parentId) => $query->where('parent_id', $parentId))
            ->when(($filters['root_only'] ?? false) && ! ($filters['parent_id'] ?? null), fn ($query) => $query->whereNull('parent_id'))
            ->when($filters['type'] ?? null, fn ($query, string $type) => $query->where('type', $type))
            ->when($filters['module'] ?? null, function ($query, string $module): void {
                $query->where(function ($query) use ($module): void {
                    $query->whereNull('supported_modules')
                        ->orWhereJsonContains('supported_modules', $module);
                });
            })
            ->when(isset($filters['status']), fn ($query) => $query->where('status', (bool) $filters['status']))
            ->orderBy('sort_order')
            ->orderBy('name')
            ->paginate((int) ($filters['per_page'] ?? 15));
    }

    public function options(array $filters = []): Collection
    {
        $limit = min(max((int) ($filters['limit'] ?? 25), 1), 200);
        $types = array_values(array_intersect(
            (array) ($filters['types'] ?? ($filters['type'] ?? [])),
            Location::TYPES
        ));
        $includeId = $filters['include_id'] ?? null;
        $excludeId = $filters['exclude_id'] ?? null;
        $parentId = $filters['parent_id'] ?? null;
        $search = trim((string) ($filters['search'] ?? ''));

        $locations = Location::query()
            ->with(['parent:id,name,parent_id,type', 'parent.parent:id,name,parent_id,type'])
            ->when($excludeId, fn ($query, int|string $id) => $query->where('id', '!=', $id))
            ->when($parentId, fn ($query, int|string $parentId) => $query->where('parent_id', $parentId))
            ->when($types !== [], fn ($query) => $query->whereIn('type', $types))
            ->when($search !== '', function ($query) use ($search): void {
                $query->where(function ($query) use ($search): void {
                    $query->where('name', 'like', "%{$search}%")
                        ->orWhere('country_code', 'like', "%{$search}%")
                        ->orWhereHas('parent', fn ($query) => $query->where('name', 'like', "%{$search}%"));
                });
            })
            ->when($filters['module'] ?? null, function ($query, string $module): void {
                $query->where(function ($query) use ($module): void {
                    $query->whereNull('supported_modules')
                        ->orWhereJsonContains('supported_modules', $module);
                });
            })
            ->where('status', true)
            ->orderBy('sort_order')
            ->orderBy('name')
            ->limit($limit)
            ->get();

        if ($includeId && (string) $includeId !== (string) $excludeId && ! $locations->contains('id', (int) $includeId)) {
            $selectedLocation = Location::query()
                ->with('parent:id,name,parent_id,type')
                ->where('status', true)
                ->when($types !== [], fn ($query) => $query->whereIn('type', $types))
                ->find($includeId);

            if ($selectedLocation) {
                $locations->prepend($selectedLocation);
            }
        }

        return $locations;
    }

    public function countryOptions(array $filters = []): Collection
    {
        $limit = min(max((int) ($filters['limit'] ?? 25), 1), 200);
        $search = trim((string) ($filters['search'] ?? ''));
        $module = trim((string) ($filters['module'] ?? ''));

        $countries = Location::query()
            ->select(['id', 'name', 'country_code', 'image'])
            ->where('type', Location::TYPE_COUNTRY)
            ->where('status', true)
            ->when($module !== '' && $module !== 'all', function ($query) use ($module): void {
                $query->where(function ($query) use ($module): void {
                    $query->whereNull('supported_modules')
                        ->orWhereJsonContains('supported_modules', $module);
                });
            })
            ->when($search !== '', function ($query) use ($search): void {
                $query->where(function ($query) use ($search): void {
                    $query->where('name', 'like', "%{$search}%")
                        ->orWhere('country_code', 'like', "%{$search}%");
                });
            })
            ->orderBy('name')
            ->limit($limit)
            ->get()
            ->unique(fn (Location $country): string => Str::lower(trim($country->name)))
            ->values();

        $selectedId = $filters['selected_id'] ?? null;
        $selectedName = trim((string) ($filters['selected_name'] ?? ''));

        if ($selectedId || $selectedName !== '') {
            $selected = Location::query()
                ->select(['id', 'name', 'country_code', 'image'])
                ->where('type', Location::TYPE_COUNTRY)
                ->where('status', true)
                ->when($selectedId, fn ($query, int|string $id) => $query->whereKey($id))
                ->when(! $selectedId && $selectedName !== '', fn ($query) => $query->where('name', $selectedName))
                ->first();

            if ($selected && ! $countries->contains('id', $selected->id)) {
                $countries->push($selected);
            }
        }

        return $countries
            ->unique(fn (Location $country): string => Str::lower(trim($country->name)))
            ->sortBy('name', SORT_NATURAL | SORT_FLAG_CASE)
            ->values();
    }

    public function locationSelectOptions(array $filters = []): array
    {
        $limit = min(max((int) ($filters['limit'] ?? 25), 1), 200);
        $type = $filters['type'] ?? null;
        $parentId = $filters['parent_id'] ?? null;
        $module = trim((string) ($filters['module'] ?? ''));
        $search = trim((string) ($filters['search'] ?? ''));
        $selectedId = $filters['selected_id'] ?? null;
        $selectedName = trim((string) ($filters['selected_name'] ?? ''));
        $selectedCountryCode = trim((string) ($filters['selected_country_code'] ?? ''));

        $locations = Location::query()
            ->when($type, fn ($q) => $q->where('type', $type))
            ->when($parentId, fn ($q) => $q->where('parent_id', $parentId))
            ->when($module !== '' && $module !== 'all', function ($query) use ($module): void {
                $query->where(function ($query) use ($module): void {
                    $query->whereNull('supported_modules')
                        ->orWhereJsonContains('supported_modules', $module);
                });
            })
            ->when($search !== '', function ($query) use ($search): void {
                $query->where(function ($query) use ($search): void {
                    $query->where('name', 'like', "%{$search}%")
                        ->orWhere('country_code', 'like', "%{$search}%");
                });
            })
            ->where('status', true)
            ->orderBy('sort_order')
            ->orderBy('name')
            ->limit($limit)
            ->get(['id', 'parent_id', 'type', 'name', 'country_code', 'image']);

        if ($selectedId && ! $locations->contains('id', (int) $selectedId)) {
            $selected = Location::query()
                ->where('status', true)
                ->when($type, fn ($q) => $q->where('type', $type))
                ->find($selectedId, ['id', 'parent_id', 'type', 'name', 'country_code', 'image']);

            if ($selected) {
                $locations->prepend($selected);
            }
        }

        if (! $selectedId && $selectedName !== '' && ! $locations->firstWhere('name', $selectedName)) {
            $selected = Location::query()
                ->where('status', true)
                ->when($type, fn ($q) => $q->where('type', $type))
                ->where('name', $selectedName)
                ->first(['id', 'parent_id', 'type', 'name', 'country_code', 'image']);

            if ($selected) {
                $locations->prepend($selected);
            }
        }

        if (
            ! $selectedId
            && $selectedName === ''
            && $selectedCountryCode !== ''
            && ! $locations->first(
                fn (Location $location): bool => strcasecmp(
                    (string) $location->country_code,
                    $selectedCountryCode
                ) === 0
            )
        ) {
            $selected = Location::query()
                ->where('status', true)
                ->when($type, fn ($q) => $q->where('type', $type))
                ->where('country_code', $selectedCountryCode)
                ->first(['id', 'parent_id', 'type', 'name', 'country_code', 'image']);

            if ($selected) {
                $locations->prepend($selected);
            }
        }

        return $locations->map(fn (Location $loc) => [
            'id' => $loc->id,
            'parent_id' => $loc->parent_id,
            'type' => $loc->type,
            'name' => $loc->name,
            'country_code' => $loc->country_code,
            'image' => $loc->image,
        ])->values()->toArray();
    }

    public function create(array $data): Location
    {
        return DB::transaction(function () use ($data): Location {
            $data = $this->normalize($data);

            return Location::create($data)->fresh(['parent']);
        });
    }

    /**
     * Saves a place found by PlaceLookupService under its country, or returns the location
     * already saved with that name there (filling in coordinates it lacks).
     */
    public function createFromPlace(array $place): Location
    {
        return DB::transaction(function () use ($place): Location {
            $countryId = empty($place['country_code']) ? null : Location::query()
                ->where('type', Location::TYPE_COUNTRY)
                ->where('country_code', strtoupper($place['country_code']))
                ->value('id');

            $location = Location::query()
                ->where('name', $place['name'])
                ->where('parent_id', $countryId)
                ->where('type', '!=', Location::TYPE_COUNTRY)
                ->first();

            if ($location) {
                if ($location->latitude === null || $location->longitude === null) {
                    $location->update(['latitude' => $place['latitude'], 'longitude' => $place['longitude']]);
                }

                return $location->fresh(['parent']);
            }

            $baseSlug = Str::slug($place['name']) ?: 'location';
            $slug = $baseSlug;
            for ($suffix = 2; Location::withTrashed()->where('slug', $slug)->exists(); $suffix++) {
                $slug = $baseSlug.'-'.$suffix;
            }

            return Location::create([
                'parent_id' => $countryId,
                'type' => $place['type'],
                'name' => $place['name'],
                'slug' => $slug,
                'country_code' => $place['country_code'] ?? null,
                'latitude' => $place['latitude'],
                'longitude' => $place['longitude'],
                'supported_modules' => null,
                'status' => true,
                'sort_order' => 0,
            ])->fresh(['parent']);
        });
    }

    public function update(Location $location, array $data): Location
    {
        return DB::transaction(function () use ($location, $data): Location {
            $location->update($this->normalize($data, $location));

            return $location->fresh(['parent']);
        });
    }

    public function delete(Location $location): void
    {
        DB::transaction(function () use ($location): void {
            $location = Location::query()->lockForUpdate()->findOrFail($location->id);

            if ($location->children()->exists()) {
                throw ValidationException::withMessages([
                    'location' => 'Delete or move all child locations before deleting this location.',
                ]);
            }

            $location->delete();
        });
    }

    private function normalize(array $data, ?Location $location = null): array
    {

        $data['sort_order'] = $data['sort_order'] ?? 0;
        $data['status'] = $data['status'] ?? true;
        $data['is_featured'] = $data['is_featured'] ?? false;

        if ($data['supported_modules'] === []) {
            $data['supported_modules'] = null;
        }

        return $data;
    }
}
