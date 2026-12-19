<?php

namespace Database\Seeders;

use App\Models\Location;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Str;

/**
 * Districts (and cities) to choose from in delivery addresses and shipping zones. Safe to run again: areas that were
 * renamed, switched off or deleted in Locations are left alone.
 */
class AreaSeeder extends Seeder
{
    public function run(): void
    {
        $countries = json_decode(File::get(database_path('data/areas.json')), true, 512, JSON_THROW_ON_ERROR);

        DB::transaction(function () use ($countries): void {
            foreach ($countries as $code => $districts) {
                $country = Location::query()
                    ->where('type', Location::TYPE_COUNTRY)
                    ->where('country_code', $code)
                    ->first();
                if (! $country) {
                    continue;
                }

                foreach ($districts as $district) {
                    $parent = $this->area($country, Location::TYPE_DISTRICT, $district['name']);
                    foreach ($district['cities'] ?? [] as $city) {
                        $this->area($parent, Location::TYPE_CITY, $city);
                    }
                }
            }
        });
    }

    private function area(Location $parent, string $type, string $name): Location
    {
        return Location::withTrashed()->firstOrCreate(
            ['slug' => Str::slug($parent->slug.' '.$name)],
            [
                'parent_id' => $parent->id,
                'type' => $type,
                'name' => $name,
                'country_code' => $parent->country_code,
                'status' => true,
            ],
        );
    }
}
