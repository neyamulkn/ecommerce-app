<?php

namespace Modules\BusinessShowcase\Database\Seeders;

use Illuminate\Database\Seeder;

class DemoDataSeeder extends Seeder
{
    public function run(): void
    {
        $this->call(BusinessShowcaseDemoSeeder::class);
    }
}
