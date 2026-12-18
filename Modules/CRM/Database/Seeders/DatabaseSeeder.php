<?php

namespace Modules\CRM\Database\Seeders;

use Illuminate\Database\Seeder;

class DatabaseSeeder extends Seeder
{
    public function run(): void
    {
        $this->call([
            DefaultSettingsSeeder::class,
            TranslationSeeder::class,
        ]);
    }
}
