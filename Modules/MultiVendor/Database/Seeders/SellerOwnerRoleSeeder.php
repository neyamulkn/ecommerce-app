<?php

namespace Modules\MultiVendor\Database\Seeders;

use App\Models\Permission;
use App\Models\Role;
use Illuminate\Database\Seeder;

class SellerOwnerRoleSeeder extends Seeder
{
    public function run(): void
    {
        $role = Role::query()->updateOrCreate(
            ['slug' => 'seller-owner'],
            [
                'name' => 'Seller Owner',
                'role_for' => 'vendor',
                'seller_id' => null,
                'description' => 'Full access to the owned seller workspace.',
                'is_active' => true,
                'sort_order' => 0,
            ]
        );

        $role->permissions()->sync(
            Permission::query()
                ->where('status', true)
                ->where('permission_key', 'like', 'seller-%')
                ->pluck('id')
                ->all()
        );
    }
}
