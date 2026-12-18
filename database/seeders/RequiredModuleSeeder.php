<?php

namespace Database\Seeders;

use App\Services\Modules\ModuleInstallerService;
use Illuminate\Database\Seeder;

/**
 * Installs the modules the platform cannot run without (module.json "required": true), such as Ecommerce.
 */
class RequiredModuleSeeder extends Seeder
{
    public function run(ModuleInstallerService $installer): void
    {
        $installer->installRequired();
    }
}
