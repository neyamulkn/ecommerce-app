<?php

namespace Modules\BusinessShowcase\Database\Seeders;

use Illuminate\Database\Seeder;

class DatabaseSeeder extends Seeder
{
    public function run(): void
    {
        $this->call([
            TranslationSeeder::class,
            BusinessShowcaseHomepageSeeder::class,
            BusinessShowcasePageBuilderSeeder::class,
        ]);
    }
}
