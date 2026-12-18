<?php

namespace Tests\Feature;

use App\Models\Module;
use App\Models\Permission;
use App\Models\Role;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Route;
use Laravel\Sanctum\Sanctum;
use Modules\Ecommerce\Models\EcommerceOrder;
use Modules\Ecommerce\Providers\EcommerceServiceProvider;
use Tests\TestCase;
use Tests\RequiresModules;

#[RequiresModules('Ecommerce')]
class EcommerceOrderAccessTest extends TestCase
{
    use RefreshDatabase;

    protected function afterRefreshingDatabase(): void
    {
        $this->artisan('migrate', [
            '--path' => 'Modules/Ecommerce/Database/Migrations',
            '--force' => true,
        ])->assertExitCode(0);

        $this->app->register(EcommerceServiceProvider::class);
        Route::middleware(['api', 'auth:sanctum'])
            ->prefix('api/v1/admin')
            ->group(base_path('Modules/Ecommerce/Routes/admin_api.php'));
    }

    public function test_staff_without_global_order_access_only_sees_and_updates_assigned_orders(): void
    {
        $staff = $this->staffWithPermission('ecommerce-orders-edit');
        $assigned = $this->order(['assigned_to' => $staff->id]);
        $other = $this->order();
        Sanctum::actingAs($staff);

        $this->getJson('/api/v1/admin/ecommerce/orders')
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', $assigned->id);

        $this->getJson("/api/v1/admin/ecommerce/orders/{$assigned->id}/workspace")
            ->assertOk();
        $this->getJson("/api/v1/admin/ecommerce/orders/{$other->id}/workspace")
            ->assertForbidden();

        $this->putJson("/api/v1/admin/ecommerce/orders/{$assigned->id}", [
            'order_status' => 'confirmed',
        ])->assertOk();
        $this->putJson("/api/v1/admin/ecommerce/orders/{$other->id}", [
            'order_status' => 'confirmed',
        ])->assertForbidden();

        $this->assertSame('confirmed', $assigned->refresh()->order_status);
        $this->assertSame('pending', $other->refresh()->order_status);
    }

    public function test_bulk_update_rejects_orders_outside_the_staff_visibility_scope(): void
    {
        $staff = $this->staffWithPermission('ecommerce-orders-edit');
        $assigned = $this->order(['assigned_to' => $staff->id]);
        $other = $this->order();
        Sanctum::actingAs($staff);

        $this->postJson('/api/v1/admin/ecommerce/orders/bulk-status', [
            'order_ids' => [$assigned->id, $other->id],
            'order_status' => 'confirmed',
        ])->assertForbidden();

        $this->assertSame('pending', $assigned->refresh()->order_status);
        $this->assertSame('pending', $other->refresh()->order_status);
    }

    private function staffWithPermission(string $permissionKey): User
    {
        $module = Module::query()->create([
            'slug' => 'ecommerce-orders-test',
            'name' => 'Ecommerce Orders Test',
            'module_for' => 'admin',
        ]);
        $permission = Permission::query()->create([
            'module_id' => $module->id,
            'permission_key' => $permissionKey,
            'name' => 'Update Order',
            'action' => 'edit',
            'status' => true,
        ]);
        $role = Role::query()->create([
            'name' => 'Order Staff',
            'slug' => 'order-staff-'.str()->lower(str()->random(6)),
            'role_for' => 'admin',
            'is_active' => true,
        ]);
        $role->permissions()->attach($permission);
        $staff = User::factory()->create(['status' => 'active']);
        $staff->roles()->attach($role);

        return $staff;
    }

    private function order(array $attributes = []): EcommerceOrder
    {
        return EcommerceOrder::query()->create([
            'order_number' => 'EC-ACCESS-'.str()->upper(str()->random(8)),
            'sales_channel' => EcommerceOrder::SALES_CHANNEL_ADMIN,
            'customer_name' => 'Access Test Customer',
            'currency' => 'BDT',
            'subtotal' => 100,
            'discount_total' => 0,
            'shipping_total' => 0,
            'tax_total' => 0,
            'grand_total' => 100,
            'order_status' => 'pending',
            'payment_status' => 'unpaid',
            'placed_at' => now(),
            ...$attributes,
        ]);
    }
}
