<?php

namespace Database\Seeders;

use App\Services\Builder\DetailsBuilderService;
use App\Services\Theme\ActiveTheme;
use App\Services\Theme\ThemeDemoImporter;
use Illuminate\Database\Seeder;

/**
 * The default storefront's menus, homepage and footer, from resources/js/frontend/demo (the same JSON format a
 * theme ships in its demo folder). Only what the site does not have yet is added, so an admin's edits are kept.
 */
class StorefrontDemoSeeder extends Seeder
{
    public function run(ThemeDemoImporter $importer, DetailsBuilderService $templates): void
    {
        $importer->import(ActiveTheme::BASE);
        $templates->invalidatePublishedTemplateCache('site-footer');
    }
}
