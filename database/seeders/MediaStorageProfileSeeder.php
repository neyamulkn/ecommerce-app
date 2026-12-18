<?php

namespace Database\Seeders;

use App\Models\MediaStorageProfile;
use Illuminate\Database\Seeder;

class MediaStorageProfileSeeder extends Seeder
{
    public function run(): void
    {
        MediaStorageProfile::query()->firstOrCreate(
            ['slug' => 'public-default'],
            [
                'name' => 'Public media',
                'driver' => 'public',
                'provider' => null,
                'purpose' => MediaStorageProfile::PURPOSE_PUBLIC,
                'configuration' => null,
                'base_url' => '/storage',
                'is_default' => true,
                'is_active' => true,
                'is_read_only' => false,
            ],
        );

        MediaStorageProfile::query()->firstOrCreate(
            ['slug' => MediaStorageProfile::PRIVATE_LOCAL_SLUG],
            [
                'name' => 'Private files',
                'driver' => 'local',
                'provider' => null,
                'purpose' => MediaStorageProfile::PURPOSE_PRIVATE,
                'configuration' => null,
                'base_url' => '/private-media',
                'is_default' => true,
                'is_active' => true,
                'is_read_only' => false,
            ],
        );
    }
}
