<?php

namespace Tests\Feature;

use App\Models\Currency;
use App\Models\InstalledPackage;
use App\Models\Module;
use App\Models\Permission;
use App\Models\Role;
use App\Models\User;
use App\Services\Packages\PackageRouteLoader;
use Database\Seeders\PaymentMethodSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Cache;
use Laravel\Sanctum\Sanctum;
use Modules\HRM\Models\Employee;
use Modules\HRM\Models\SalaryAdvance;
use Tests\TestCase;

class HrmPayrollApiTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        Artisan::call('migrate', [
            '--path' => 'Modules/HRM/Database/Migrations',
            '--force' => true,
        ]);

        Cache::flush();

        // Module admin_api routes are only registered for modules present in
        // installed_packages (see PackageRouteLoader) — that table is empty on
        // a fresh test database, and route registration already ran once
        // during app boot before this setUp() executes. Insert the row and
        // re-run route registration now that the schema/state is ready.
        InstalledPackage::query()->firstOrCreate(
            ['slug' => 'hrm'],
            ['name' => 'HRM', 'status' => InstalledPackage::STATUS_ENABLED]
        );
        PackageRouteLoader::loadAdminApiRoutes();

        $this->seed(PaymentMethodSeeder::class);
        Currency::query()->create([
            'code' => 'BDT', 'name' => 'Bangladeshi Taka', 'symbol' => '৳', 'symbol_position' => 'before',
            'decimal_places' => 2, 'decimal_separator' => '.', 'thousand_separator' => ',', 'exchange_rate' => 1,
            'is_base' => true, 'status' => Currency::STATUS_ACTIVE,
        ]);

        Sanctum::actingAs($this->superAdmin());
    }

    public function test_generate_only_includes_employees_on_the_matching_pay_cycle(): void
    {
        $this->employee('Monthly Ahmed', 'monthly', 40000);
        $this->employee('Weekly Karim', 'weekly', 7000);

        $response = $this->postJson('/api/v1/admin/hrm/payroll-runs/generate', [
            'frequency' => 'monthly', 'month' => 8, 'year' => 2026,
        ])->assertOk();

        $runId = $response->json('data.id');
        $show = $this->getJson("/api/v1/admin/hrm/payroll-runs/{$runId}")->assertOk();

        $names = collect($show->json('data.items'))->pluck('employee.name')->all();
        $this->assertSame(['Monthly Ahmed'], $names);
    }

    public function test_full_lifecycle_from_draft_to_paid_creates_a_linked_expense(): void
    {
        $this->employee('Rahim', 'monthly', 30000);

        $runId = $this->postJson('/api/v1/admin/hrm/payroll-runs/generate', [
            'frequency' => 'monthly', 'month' => 8, 'year' => 2026,
        ])->assertOk()->json('data.id');

        $this->postJson("/api/v1/admin/hrm/payroll-runs/{$runId}/review")
            ->assertOk()->assertJsonPath('data.status', 'review');

        $this->postJson("/api/v1/admin/hrm/payroll-runs/{$runId}/approve")
            ->assertOk()->assertJsonPath('data.status', 'approved');

        $paid = $this->postJson("/api/v1/admin/hrm/payroll-runs/{$runId}/mark-paid", [
            'amount' => 30000, 'date' => '2026-08-31', 'method' => 'cash',
        ])->assertOk();

        $paid->assertJsonPath('data.status', 'paid');
        $this->assertNotNull($paid->json('data.expense.id'));
        $this->assertSame('30000.00', $paid->json('data.expense.total_amount'));
    }

    public function test_reject_sends_a_submitted_run_back_to_draft_with_the_comment(): void
    {
        $this->employee('Reject Case', 'monthly', 20000);

        $runId = $this->postJson('/api/v1/admin/hrm/payroll-runs/generate', [
            'frequency' => 'monthly', 'month' => 8, 'year' => 2026,
        ])->assertOk()->json('data.id');

        $this->postJson("/api/v1/admin/hrm/payroll-runs/{$runId}/review")->assertOk();

        $this->postJson("/api/v1/admin/hrm/payroll-runs/{$runId}/reject", [
            'comment' => 'Overtime looks wrong',
        ])->assertOk()
            ->assertJsonPath('data.status', 'draft')
            ->assertJsonPath('data.review_comment', 'Overtime looks wrong');
    }

    public function test_deleting_a_draft_releases_its_claimed_salary_advance(): void
    {
        $employee = $this->employee('Advance Case', 'monthly', 20000);
        $advance = SalaryAdvance::create([
            'employee_id' => $employee->id, 'amount' => 1000, 'status' => 'approved',
        ]);

        $runId = $this->postJson('/api/v1/admin/hrm/payroll-runs/generate', [
            'frequency' => 'monthly', 'month' => 8, 'year' => 2026,
        ])->assertOk()->json('data.id');

        $this->assertSame($advance->fresh()->status, 'approved');
        $this->assertNotNull($advance->fresh()->payroll_item_id);

        $this->deleteJson("/api/v1/admin/hrm/payroll-runs/{$runId}")->assertOk();

        $this->assertNull($advance->fresh()->payroll_item_id);
    }

    public function test_overlapping_period_for_the_same_frequency_is_rejected(): void
    {
        $this->employee('Weekly One', 'weekly', 7000);

        $this->postJson('/api/v1/admin/hrm/payroll-runs/generate', [
            'frequency' => 'weekly', 'period_start' => '2026-08-03',
        ])->assertOk();

        $this->postJson('/api/v1/admin/hrm/payroll-runs/generate', [
            'frequency' => 'weekly', 'period_start' => '2026-08-06',
        ])->assertUnprocessable();
    }

    public function test_generate_requires_prepare_permission_not_just_view(): void
    {
        Sanctum::actingAs($this->userWithPermissions(['hrm-payroll']));

        $this->postJson('/api/v1/admin/hrm/payroll-runs/generate', [
            'frequency' => 'monthly', 'month' => 8, 'year' => 2026,
        ])->assertForbidden();
    }

    public function test_approve_requires_approve_permission_even_for_a_preparer(): void
    {
        $this->employee('Preparer Only', 'monthly', 20000);
        Sanctum::actingAs($this->userWithPermissions(['hrm-payroll', 'hrm-payroll-prepare']));

        $runId = $this->postJson('/api/v1/admin/hrm/payroll-runs/generate', [
            'frequency' => 'monthly', 'month' => 8, 'year' => 2026,
        ])->assertOk()->json('data.id');

        $this->postJson("/api/v1/admin/hrm/payroll-runs/{$runId}/review")->assertOk();
        $this->postJson("/api/v1/admin/hrm/payroll-runs/{$runId}/approve")->assertForbidden();
    }

    public function test_payslips_list_is_paginated(): void
    {
        $this->employee('Emp One', 'monthly', 10000);
        $this->employee('Emp Two', 'monthly', 10000);
        $this->employee('Emp Three', 'monthly', 10000);

        $runId = $this->postJson('/api/v1/admin/hrm/payroll-runs/generate', [
            'frequency' => 'monthly', 'month' => 8, 'year' => 2026,
        ])->assertOk()->json('data.id');

        $response = $this->getJson("/api/v1/admin/hrm/payroll-runs/{$runId}/payslips?per_page=2")->assertOk();

        $this->assertCount(2, $response->json('data'));
        $this->assertSame(3, $response->json('total'));
        $this->assertSame(2, $response->json('last_page'));
    }

    public function test_year_to_date_summary_only_counts_finalized_runs(): void
    {
        $employee = $this->employee('YTD Case', 'monthly', 10000);

        $augustId = $this->postJson('/api/v1/admin/hrm/payroll-runs/generate', [
            'frequency' => 'monthly', 'month' => 8, 'year' => 2026,
        ])->assertOk()->json('data.id');
        $this->postJson("/api/v1/admin/hrm/payroll-runs/{$augustId}/review")->assertOk();
        $this->postJson("/api/v1/admin/hrm/payroll-runs/{$augustId}/approve")->assertOk();

        // September stays a draft — must not count toward YTD.
        $this->postJson('/api/v1/admin/hrm/payroll-runs/generate', [
            'frequency' => 'monthly', 'month' => 9, 'year' => 2026,
        ])->assertOk();

        $response = $this->getJson('/api/v1/admin/hrm/payroll-items/ytd-summary?'.http_build_query([
            'employee_id' => $employee->id, 'through_run_id' => $augustId,
        ]))->assertOk();

        $response->assertJsonPath('data.run_count', 1);
        $response->assertJsonPath('data.net', 10000);
    }

    private function employee(string $name, string $frequency, float $basicSalary): Employee
    {
        static $sequence = 0;
        $sequence++;

        return Employee::create([
            'employee_number' => 'EMP-TEST-'.$sequence,
            'name' => $name,
            'joining_date' => '2026-01-01',
            'status' => 'active',
            'payment_frequency' => $frequency,
            'basic_salary' => $basicSalary,
        ]);
    }

    private function userWithPermissions(array $permissionKeys): User
    {
        $user = User::factory()->create();
        $role = Role::query()->create([
            'name' => 'Test Role', 'slug' => 'test-role-'.$user->id, 'role_for' => 'admin', 'is_active' => true,
        ]);
        $module = Module::query()->firstOrCreate(
            ['slug' => 'hrm-payroll'],
            ['name' => 'Payroll', 'module_for' => 'admin', 'is_active' => true]
        );

        foreach ($permissionKeys as $key) {
            $permission = Permission::query()->firstOrCreate(
                ['permission_key' => $key],
                ['module_id' => $module->id, 'name' => $key, 'action' => 'manage', 'status' => true]
            );
            $role->permissions()->attach($permission->id);
        }

        $user->roles()->attach($role->id);
        Cache::forget("user_permissions_{$user->id}");

        return $user;
    }

    private function superAdmin(): User
    {
        $user = User::factory()->create();
        $role = Role::query()->create(['name' => 'Super Admin', 'slug' => 'super-admin', 'role_for' => 'admin', 'is_active' => true]);
        $user->roles()->attach($role);

        return $user;
    }
}
