<?php

namespace Modules\TaskManagement\Database\Seeders;

use App\Services\Translations\TranslationFileSeeder;
use Illuminate\Database\Seeder;

class TranslationSeeder extends Seeder
{
    public function run(TranslationFileSeeder $translations): void
    {
        $translations->seedFromBasePath(dirname(__DIR__, 2) . DIRECTORY_SEPARATOR . 'Resources' . DIRECTORY_SEPARATOR . 'lang');
    }
}