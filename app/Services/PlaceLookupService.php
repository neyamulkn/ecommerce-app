<?php

namespace App\Services;

use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use Throwable;

/**
 * Finds real-world places (name, coordinates, country) on OpenStreetMap so admins can add
 * a location that is not in the locations table yet.
 */
class PlaceLookupService
{
    private const ENDPOINT = 'https://nominatim.openstreetmap.org/search';

    private const CITY_TYPES = ['city', 'town', 'village', 'municipality', 'hamlet'];

    /** @return array<int, array{name: string, label: string, type: string, latitude: float, longitude: float, country_code: string|null}> */
    public function search(string $query, int $limit = 5): array
    {
        $query = trim($query);

        if (mb_strlen($query) < 3) {
            return [];
        }

        // Nominatim allows about one request a second, so each search is fetched once a day.
        return Cache::remember('place-lookup:'.md5(mb_strtolower($query).'|'.$limit), now()->addDay(), function () use ($query, $limit): array {
            try {
                $response = Http::acceptJson()
                    ->withUserAgent(config('app.name').' ('.config('app.url').')')
                    ->connectTimeout(5)
                    ->timeout(10)
                    ->get(self::ENDPOINT, [
                        'q' => $query,
                        'format' => 'jsonv2',
                        'addressdetails' => 1,
                        'limit' => $limit,
                        'accept-language' => 'en',
                    ]);
            } catch (Throwable $exception) {
                Log::warning('Place lookup failed.', ['query' => $query, 'error' => $exception->getMessage()]);

                return [];
            }

            if (! $response->successful()) {
                return [];
            }

            return collect($response->json())
                ->filter(fn ($place) => is_array($place) && isset($place['lat'], $place['lon']))
                ->map(fn (array $place) => [
                    'name' => $place['name'] ?: trim(explode(',', $place['display_name'] ?? '')[0]),
                    'label' => $place['display_name'] ?? '',
                    'type' => in_array($place['addresstype'] ?? '', self::CITY_TYPES, true) ? 'city' : 'area',
                    'latitude' => round((float) $place['lat'], 7),
                    'longitude' => round((float) $place['lon'], 7),
                    'country_code' => isset($place['address']['country_code']) ? strtoupper($place['address']['country_code']) : null,
                ])
                ->filter(fn (array $place) => $place['name'] !== '')
                ->values()
                ->all();
        });
    }
}
