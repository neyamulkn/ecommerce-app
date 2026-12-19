<?php

namespace Modules\Ecommerce\Database\Seeders;

use Illuminate\Database\Seeder;

class DemoDataSeeder extends Seeder
{
    public function run(): void
    {
        $this->call([EcommerceProductSeeder::class, EcommerceStorefrontDemoSeeder::class, ShippingZoneDemoSeeder::class]);
    }
}
