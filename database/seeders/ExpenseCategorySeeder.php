<?php

namespace Database\Seeders;

use App\Models\ExpenseCategory;
use Illuminate\Database\Seeder;
use Illuminate\Support\Str;

class ExpenseCategorySeeder extends Seeder
{
    public function run(): void
    {
        $categories = [
            ['name' => 'Office Rent', 'modules' => ['general'], 'quick' => true],
            ['name' => 'Staff Salary & Allowance', 'modules' => ['general'], 'quick' => true],
            ['name' => 'Office Supplies', 'modules' => ['general'], 'quick' => true],
            ['name' => 'Software & Subscriptions', 'modules' => ['general'], 'quick' => true],
            ['name' => 'Marketing & Advertising', 'modules' => ['general'], 'quick' => true],
            ['name' => 'Bank & Payment Charges', 'modules' => ['general'], 'quick' => true],
            ['name' => 'Professional & Legal Fees', 'modules' => ['general']],
            ['name' => 'Repairs & Maintenance', 'modules' => ['general']],
            ['name' => 'Courier & Delivery Charges', 'modules' => ['general'], 'quick' => true],
            ['name' => 'Packaging Materials', 'modules' => ['general']],
            ['name' => 'Warehouse & Storage', 'modules' => ['general']],
            ['name' => 'Payment Gateway Fees', 'modules' => ['general']],
            ['name' => 'Staff Conveyance', 'modules' => ['general']],
            ['name' => 'Training & Development', 'modules' => ['general']],
        ];

        foreach ($categories as $category) {
            ExpenseCategory::query()->updateOrCreate(
                ['slug' => Str::slug($category['name'])],
                [
                    'name' => $category['name'],
                    'applicable_modules' => $category['modules'],
                    'requires_source' => false,
                    'is_quick' => $category['quick'] ?? false,
                    'is_other' => false,
                    'is_active' => true,
                ],
            );
        }
    }
}
