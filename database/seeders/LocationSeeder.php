<?php

namespace Database\Seeders;

use App\Models\Location;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Str;
use RuntimeException;

class LocationSeeder extends Seeder
{
    public function run(): void
    {
        $path = database_path('data/countries.json');

        if (! File::exists($path)) {
            throw new RuntimeException("Country dataset not found: {$path}");
        }

        $countries = json_decode(
            File::get($path),
            true,
            512,
            JSON_THROW_ON_ERROR
        );

        DB::transaction(function () use ($countries): void {
            foreach ($countries as $index => $country) {
                $code = strtoupper($country['country_code']);
                $flag = $country['flag'] ?? "/assets/images/flags/" . strtolower($code) . ".png";

                // Keep image null when the corresponding flag file is unavailable.
                $image = File::exists(public_path($flag)) ? $flag : null;
                $existing = Location::withTrashed()
                    ->where('type', 'country')
                    ->where('country_code', $code)
                    ->first();

                $location = Location::withTrashed()->updateOrCreate(
                    [
                        'type' => 'country',
                        'country_code' => $code,
                    ],
                    [
                        'parent_id' => null,
                        'name' => $country['name'],
                        'slug' => filled($existing?->slug)
                            ? $existing->slug
                            : $this->uniqueCountrySlug($country['name'], $code, $existing?->id),
                        'postal_code' => null,
                        'timezone' => $country['timezone'] ?? null,
                        'currency_code' => $country['currency_code'] ?? null,
                        'phone_code' => $country['phone_code'] ?? null,
                        'latitude' => $country['latitude'] ?? null,
                        'longitude' => $country['longitude'] ?? null,
                        'image' => $image,
                        'banner_image' => null,
                        'is_featured' => $code === 'BD',
                        'description' => null,
                        'sort_order' => $index + 1,
                        'status' => true,
                    ]
                );

                if ($location->trashed()) {
                    $location->restore();
                }
            }
        });
    }

    private function uniqueCountrySlug(string $name, string $code, ?int $ignoreId = null): string
    {
        $base = Str::slug($name) ?: strtolower($code);
        $slug = $base;

        $exists = fn (string $value): bool => Location::withTrashed()
            ->where('slug', $value)
            ->when($ignoreId, fn ($query) => $query->whereKeyNot($ignoreId))
            ->exists();

        if (! $exists($slug)) {
            return $slug;
        }

        $slug = $base.'-'.strtolower($code);
        if (! $exists($slug)) {
            return $slug;
        }

        $counter = 2;
        while ($exists("{$slug}-{$counter}")) {
            $counter++;
        }

        return "{$slug}-{$counter}";
    }
}
