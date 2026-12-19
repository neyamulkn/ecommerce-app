<?php

namespace Modules\Ecommerce\Services;

use App\Models\Location;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;
use Modules\Ecommerce\Models\EcommerceShippingZone;

/** Delivery zones: which areas they cover, and how an address finds its zone. */
class EcommerceShippingZoneService
{
    private const ZONES_KEY = 'ecommerce:shipping-zones:v2';

    private const AREAS_KEY = 'ecommerce:shipping-areas:v1';

    private const MAX_DEPTH = 5;

    /** @return array<int, array<string, mixed>> active zones with their rate and `location_ids` */
    public function active(): array
    {
        return Cache::rememberForever(self::ZONES_KEY, fn (): array => EcommerceShippingZone::query()
            ->where('is_active', true)
            ->with('locations:id')
            ->orderBy('sort_order')
            ->orderBy('id')
            ->get()
            ->map(fn (EcommerceShippingZone $zone): array => [
                ...$zone->only([
                    'id', 'name', 'base_charge', 'included_weight', 'extra_charge', 'free_over',
                    'min_days', 'max_days', 'cod_allowed', 'is_fallback',
                ]),
                'location_ids' => $zone->locations->modelKeys(),
            ])
            ->all());
    }

    public function enabled(): bool
    {
        return $this->active() !== [];
    }

    /** The zone of an area: the closest match wins, so "Dhaka City" beats "Dhaka", which beats "Bangladesh". */
    public function zoneFor(int $locationId): ?array
    {
        $chain = $this->locationChain($locationId);
        if ($chain->isEmpty()) {
            return null;
        }
        $zones = collect($this->active());

        foreach ($chain as $location) {
            $zone = $zones->first(fn (array $zone): bool => in_array($location->id, $zone['location_ids'], true));
            if ($zone) {
                return $zone;
            }
        }

        return $zones->firstWhere('is_fallback', true);
    }

    /**
     * Countries the store delivers to, with the areas to choose from inside them.
     *
     * @return array<int, array{id: int, name: string, code: ?string, areas: array<int, array{id: int, name: string, has_areas: bool}>}>
     */
    public function deliveryAreas(): array
    {
        if (! $this->enabled()) {
            return [];
        }

        return Cache::remember(self::AREAS_KEY, now()->addMinutes(10), function (): array {
            $zones = collect($this->active());
            $children = Location::query()
                ->where('type', '!=', Location::TYPE_COUNTRY)
                ->whereNotNull('parent_id')
                ->where('status', true)
                ->orderBy('name')
                ->get(['id', 'parent_id', 'name'])
                ->groupBy('parent_id');
            $zoned = array_flip($zones->pluck('location_ids')->flatten()->all());
            $coversAll = $zones->contains('is_fallback', true);

            return Location::query()
                ->where('type', Location::TYPE_COUNTRY)
                ->where('status', true)
                ->orderBy('name')
                ->get(['id', 'name', 'country_code'])
                ->map(function (Location $country) use ($children, $zoned, $coversAll): ?array {
                    $covered = $coversAll || isset($zoned[$country->id]);
                    $areas = $this->areasBelow($country->id, $children, $zoned, $covered);

                    return $covered || $areas !== [] ? [
                        'id' => $country->id,
                        'name' => $country->name,
                        'code' => $country->country_code,
                        'areas' => $areas,
                    ] : null;
                })
                ->filter()
                ->values()
                ->all();
        });
    }

    /** The store's own country (Settings → General), when it delivers there. */
    public function defaultCountryId(): ?int
    {
        $code = strtoupper(trim((string) data_get(site_settings('site_settings', [], null, true), 'default_country', '')));

        return collect($this->deliveryAreas())->firstWhere('code', $code)['id'] ?? null;
    }

    /** The delivery area of an address, by its chosen area or by the names typed or saved in it. */
    public function matchAddress(?array $address): ?int
    {
        if (! $address) {
            return null;
        }
        $countries = $this->deliveryAreas();
        $id = (int) ($address['location_id'] ?? 0);
        if ($id) {
            foreach ($countries as $country) {
                // A country with areas needs one of them, so the courier knows where to go.
                if ($country['areas'] === [] ? $country['id'] === $id : in_array($id, array_column($country['areas'], 'id'), true)) {
                    return $id;
                }
            }
        }

        $same = fn (?string $name, mixed $typed): bool => is_string($typed) && trim($typed) !== ''
            && mb_strtolower((string) $name) === mb_strtolower(trim($typed));
        foreach ($countries as $country) {
            if (! $same($country['name'], $address['country'] ?? null) && ! $same($country['code'], $address['country'] ?? null)) {
                continue;
            }
            if ($country['areas'] === []) {
                return $country['id'];
            }
            foreach (['area', 'city', 'state'] as $key) {
                $area = collect($country['areas'])->first(fn (array $area): bool => $same($area['name'], $address[$key] ?? null));
                // "Dhaka" alone could be the city or the rest of the district: let the customer choose.
                if ($area && ! $area['has_areas']) {
                    return $area['id'];
                }
            }
        }

        return null;
    }

    /** Address parts of a chosen area, so the order reads the same wherever it is shown. */
    public function addressParts(int $locationId): array
    {
        $chain = $this->locationChain($locationId);
        $name = fn (string ...$types): ?string => $chain->first(fn (Location $item): bool => in_array($item->type, $types, true))?->name;

        return array_filter([
            'location_id' => $locationId,
            'area' => $name(Location::TYPE_AREA, Location::TYPE_CITY),
            'state' => $name(Location::TYPE_DISTRICT, Location::TYPE_STATE),
            'country' => $name(Location::TYPE_COUNTRY),
        ]);
    }

    public function save(EcommerceShippingZone $zone, array $data): EcommerceShippingZone
    {
        $zone = DB::transaction(function () use ($zone, $data): EcommerceShippingZone {
            $locationIds = array_values(array_unique(array_map('intval', $data['location_ids'] ?? [])));
            $taken = DB::table('ecommerce_shipping_zone_locations as link')
                ->join('ecommerce_shipping_zones as zones', 'zones.id', '=', 'link.zone_id')
                ->join('locations', 'locations.id', '=', 'link.location_id')
                ->whereIn('link.location_id', $locationIds)
                ->when($zone->exists, fn ($query) => $query->where('link.zone_id', '!=', $zone->id))
                ->first(['locations.name as location', 'zones.name as zone']);
            if ($taken) {
                throw ValidationException::withMessages([
                    'location_ids' => "{$taken->location} is already in the zone “{$taken->zone}”.",
                ]);
            }

            $zone->fill(collect($data)->except('location_ids')->all())->save();
            $zone->locations()->sync($locationIds);
            if ($zone->is_fallback) {
                EcommerceShippingZone::query()
                    ->whereKeyNot($zone->id)
                    ->where('is_fallback', true)
                    ->update(['is_fallback' => false]);
            }

            return $zone;
        });
        self::forgetCache();

        return $zone->load('locations:id,name,type,parent_id');
    }

    public function delete(EcommerceShippingZone $zone): void
    {
        $zone->delete();
        self::forgetCache();
    }

    public static function forgetCache(): void
    {
        Cache::forget(self::ZONES_KEY);
        Cache::forget(self::AREAS_KEY);
    }

    /** The location and its parents, closest first; empty when the location is gone or switched off. */
    private function locationChain(int $locationId): Collection
    {
        $chain = collect();
        $location = Location::query()->where('status', true)->find($locationId);
        while ($location && $chain->count() < self::MAX_DEPTH) {
            $chain->push($location);
            $location = $location->parent_id ? Location::query()->find($location->parent_id) : null;
        }

        return $chain;
    }

    /** Only areas some zone delivers to; one with areas of its own is marked so the shop can label it. */
    private function areasBelow(int $parentId, Collection $children, array $zoned, bool $covered, int $depth = 1): array
    {
        if ($depth >= self::MAX_DEPTH) {
            return [];
        }

        return $children->get($parentId, collect())->flatMap(function (Location $area) use ($children, $zoned, $covered, $depth): array {
            $areaCovered = $covered || isset($zoned[$area->id]);
            $below = $this->areasBelow($area->id, $children, $zoned, $areaCovered, $depth + 1);

            return [
                ...$below,
                ...($areaCovered ? [['id' => $area->id, 'name' => $area->name, 'has_areas' => $below !== []]] : []),
            ];
        })->values()->all();
    }
}
