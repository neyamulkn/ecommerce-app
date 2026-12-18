<?php

namespace Modules\MultiVendor\Database\Seeders;

use Illuminate\Database\Seeder;
use Modules\MultiVendor\Models\SellerCommissionRule;

class SellerCommissionRuleSeeder extends Seeder
{
    public function run(): void
    {
        SellerCommissionRule::query()->firstOrCreate(
            ['scope' => 'global_default'],
            [
                'name' => 'Global Default',
                'calculation_type' => 'percentage',
                'percentage_rate' => 10,
                'is_active' => true,
            ],
        );
    }
}
