<?php

namespace Tests\Feature;

use App\Models\Customer;
use App\Models\Module;
use App\Models\NotificationUser;
use App\Models\Permission;
use App\Models\Role;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class CustomerStoreCreditAdminApiTest extends TestCase
{
    use RefreshDatabase;

    public function test_authorized_admin_can_adjust_and_view_customer_store_credit(): void
    {
        $admin = $this->staffWithPermissions(['customers', 'customers-store-credit-adjust']);
        $portalUser = User::factory()->create(['status' => 'active']);
        $customer = $this->customer(['portal_user_id' => $portalUser->id, 'portal_enabled' => true]);
        Sanctum::actingAs($admin);

        $this->postJson("/api/v1/admin/customers/{$customer->id}/store-credit/adjust", [
            'type' => 'credit',
            'amount' => 50,
            'currency' => 'USD',
            'note' => 'Courtesy credit',
        ])->assertOk()
            ->assertJsonPath('data.balance', '50.00')
            ->assertJsonPath('data.transaction.created_by.name', $admin->name);

        $this->postJson("/api/v1/admin/customers/{$customer->id}/store-credit/adjust", [
            'type' => 'debit',
            'amount' => 15,
            'currency' => 'USD',
            'note' => 'Correction',
        ])->assertOk()->assertJsonPath('data.balance', '35.00');

        $this->getJson("/api/v1/admin/customers/{$customer->id}/store-credit?currency=USD")
            ->assertOk()
            ->assertJsonPath('data.balance', '35.00')
            ->assertJsonCount(2, 'data.transactions');

        $this->assertSame(2, NotificationUser::query()->where('user_id', $portalUser->id)->count());
    }

    public function test_view_permission_does_not_allow_balance_adjustment(): void
    {
        Sanctum::actingAs($this->staffWithPermissions(['customers']));
        $customer = $this->customer();

        $this->getJson("/api/v1/admin/customers/{$customer->id}/store-credit?currency=USD")
            ->assertOk();
        $this->postJson("/api/v1/admin/customers/{$customer->id}/store-credit/adjust", [
            'type' => 'credit',
            'amount' => 50,
            'currency' => 'USD',
            'note' => 'Should not be allowed',
        ])->assertForbidden();
    }

    private function staffWithPermissions(array $permissionKeys): User
    {
        $module = Module::query()->create([
            'slug' => 'customers-credit-test-'.str()->lower(str()->random(6)),
            'name' => 'Customers Credit Test',
            'module_for' => 'admin',
        ]);
        $role = Role::query()->create([
            'name' => 'Customer Credit Staff',
            'slug' => 'customer-credit-staff-'.str()->lower(str()->random(6)),
            'role_for' => 'admin',
            'is_active' => true,
        ]);

        foreach ($permissionKeys as $permissionKey) {
            $permission = Permission::query()->create([
                'module_id' => $module->id,
                'permission_key' => $permissionKey,
                'name' => str($permissionKey)->headline(),
                'action' => 'manage',
                'status' => true,
            ]);
            $role->permissions()->attach($permission);
        }

        $staff = User::factory()->create(['status' => 'active']);
        $staff->roles()->attach($role);

        return $staff;
    }

    private function customer(array $attributes = []): Customer
    {
        return Customer::query()->create([
            'customer_code' => 'CUS-'.str()->upper(str()->random(8)),
            'name' => 'Store Credit Customer',
            'status' => 'active',
            ...$attributes,
        ]);
    }
}
