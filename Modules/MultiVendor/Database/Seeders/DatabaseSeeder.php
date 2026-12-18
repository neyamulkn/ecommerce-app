<?php

namespace Modules\MultiVendor\Database\Seeders;

use Illuminate\Database\Seeder;

class DatabaseSeeder extends Seeder
{
    public function run(): void
    {
        $this->call([
            TranslationSeeder::class,
            SellerOwnerRoleSeeder::class,
            SellerCommissionRuleSeeder::class,
            SellerFinanceCategorySeeder::class,
        ]);
    }
}
