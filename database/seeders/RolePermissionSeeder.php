<?php

namespace Database\Seeders;

use App\Models\Permission;
use App\Models\Role;
use App\Models\User;
use App\Models\UserRole;
use App\Services\CacheManagementService;
use Illuminate\Database\Seeder;

class RolePermissionSeeder extends Seeder
{
    public function run(): void
    {
        // Create roles
        $superAdminRole = Role::updateOrCreate(
            ['slug' => 'super-admin'],
            ['name' => 'Super Admin', 'role_for' => 'admin', 'is_active' => true]
        );

        $staffRole = Role::updateOrCreate(
            ['slug' => 'staff'],
            ['name' => 'Staff', 'role_for' => 'admin', 'is_active' => true]
        );

        // Get all permissions
        // $allPermissions = Permission::all();

        // Assign all permissions to super admin
        // $superAdminRole->permissions()->sync($allPermissions->pluck('id')->toArray());

        // Assign the permissions required by the default staff role.
        $staffPermissions = Permission::whereIn('permission_key', [
            'admin',
            'ecommerce-products',
            'ecommerce-products-create',
            'ecommerce-products-edit',
            'ecommerce-categories',
            'ecommerce-categories-edit',
            'ecommerce-orders',
            'ecommerce-orders-edit',
            'categories',
            'categories-edit',
            'locations',
            'locations-edit',
        ])->get();

        $staffRole->permissions()->sync($staffPermissions->pluck('id')->toArray());
        $staffRole->users()
            ->select('users.id')
            ->each(fn (User $user) => CacheManagementService::refreshSidebarAccessCache($user->id));

        // Attach super admin role to admin user if exists
        $adminUser = User::where('email', 'admin@gmail.com')->first();
        if ($adminUser) {
            $adminUser->roles()->syncWithoutDetaching([$superAdminRole->id]);
            CacheManagementService::refreshSidebarAccessCache($adminUser->id);
        }

        // UserRole::create([
        //     'user_id' => $adminUser->id,
        //     'role_id' => $superAdminRole->id,
        // ]);
    }
}
