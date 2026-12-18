<?php

namespace Modules\MultiVendor\Database\Seeders;

use App\Models\ExpenseCategory;
use Illuminate\Database\Seeder;

class SellerFinanceCategorySeeder extends Seeder
{
    public function run(): void
    {
        ExpenseCategory::query()->updateOrCreate(
            ['slug' => 'seller-payout'],
            [
                'name' => 'Seller Payout',
                'applicable_modules' => ['multi-vendor'],
                'requires_source' => false,
                'is_quick' => false,
                'is_other' => false,
                'is_active' => true,
            ],
        );
    }
}
