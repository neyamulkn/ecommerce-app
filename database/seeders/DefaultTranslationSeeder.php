<?php

namespace Database\Seeders;

use App\Services\Translations\TranslationFileSeeder;
use Illuminate\Database\Seeder;

class DefaultTranslationSeeder extends Seeder
{
    public function run(TranslationFileSeeder $translations): void
    {
        $translations->seedFromBasePath(resource_path('lang'));
    }
}
