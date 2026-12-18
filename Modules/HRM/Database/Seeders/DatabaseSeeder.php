<?php

namespace Modules\HRM\Database\Seeders;

use Illuminate\Database\Seeder;

class DatabaseSeeder extends Seeder
{
    public function run(): void
    {
        $this->call([
            TranslationSeeder::class,
        ]);
    }
}