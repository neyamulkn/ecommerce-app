<?php

namespace Database\Seeders;

use Illuminate\Database\Console\Seeds\WithoutModelEvents;
use Illuminate\Database\Seeder;

class DatabaseSeeder extends Seeder
{
    use WithoutModelEvents;

    public function run(): void
    {
        $this->call([
            ModuleSeeder::class,
            CurrencySeeder::class,
            SettingsSeeder::class,
            MediaStorageProfileSeeder::class,
            StorefrontDemoSeeder::class,
            GlobalSettingOptionSeeder::class,
            PaymentMethodSeeder::class,
            LanguageSeeder::class,
            DefaultTranslationSeeder::class,
            QueueManagerSeeder::class,
            LocationSeeder::class,
            AreaSeeder::class,
            ExpenseCategorySeeder::class,
            // Required modules register their permissions, so roles are assigned after them.
            RequiredModuleSeeder::class,
            RolePermissionSeeder::class,
            DemoAdminSeeder::class,
        ]);
    }
}
