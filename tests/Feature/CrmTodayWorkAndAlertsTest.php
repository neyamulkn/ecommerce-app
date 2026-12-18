<?php

namespace Tests\Feature;

use App\Models\InstalledPackage;
use App\Models\Module as AppModule;
use App\Models\Notification;
use App\Models\NotificationUser;
use App\Models\Permission;
use App\Models\Role;
use App\Models\User;
use App\Services\Packages\PackageStatusService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Route;
use Laravel\Sanctum\Sanctum;
use Modules\CRM\Database\Seeders\DefaultSettingsSeeder;
use Modules\CRM\Models\CrmFollowUp;
use Modules\CRM\Models\CrmLead;
use Modules\CRM\Services\CrmFirstResponseAlertService;
use Modules\CRM\Services\CrmLeadImportExportService;
use Modules\CRM\Services\CrmSettingsService;
use Tests\TestCase;

class CrmTodayWorkAndAlertsTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        Artisan::call('migrate', ['--path' => 'Modules/CRM/Database/Migrations', '--realpath' => false]);
        $this->seed(DefaultSettingsSeeder::class);
        InstalledPackage::query()->updateOrCreate(
            ['slug' => 'crm'],
            ['name' => 'CRM', 'version' => '1.0.0', 'status' => InstalledPackage::STATUS_ENABLED],
        );
        app(PackageStatusService::class)->forget();
        Route::middleware(['api', 'auth:sanctum'])->prefix('api/v1/admin')->group(base_path('Modules/CRM/Routes/admin_api.php'));
    }

    public function test_today_work_lists_each_kind_of_work(): void
    {
        $admin = $this->superAdmin();
        Sanctum::actingAs($admin);

        $new = $this->lead(['name' => 'Brand New']);
        $this->lead(['name' => 'Already Called', 'last_contacted_at' => now()]);
        $worked = $this->lead(['name' => 'In Progress', 'status' => 'contacted']);
        $this->followUp($worked, now()->subDay());
        $this->followUp($worked, now()->endOfDay()->subMinute());
        $idle = $this->lead(['name' => 'No Plan', 'status' => 'qualified']);
        $this->lead(['name' => 'Closed', 'status' => 'lost', 'lost_at' => now()]);

        $response = $this->getJson('/api/v1/admin/crm/today-work')
            ->assertOk()
            ->assertJsonPath('data.sections.new_leads.total', 1)
            ->assertJsonPath('data.sections.new_leads.items.0.id', $new->id)
            ->assertJsonPath('data.sections.overdue.total', 1)
            ->assertJsonPath('data.sections.today.total', 1);

        $noNextStep = collect($response->json('data.sections.no_next_step.items'))->pluck('id');
        $this->assertTrue($noNextStep->contains($idle->id));
        $this->assertFalse($noNextStep->contains($worked->id));
    }

    public function test_staff_without_crm_permission_cannot_open_today_work(): void
    {
        Sanctum::actingAs(User::factory()->create(['user_type' => 'admin', 'status' => 'active']));

        $this->getJson('/api/v1/admin/crm/today-work')->assertForbidden();
    }

    public function test_staff_only_see_their_own_leads_in_today_work(): void
    {
        $staff = User::factory()->create(['user_type' => 'admin', 'status' => 'active']);
        $module = AppModule::query()->create(['slug' => 'crm-work-test', 'name' => 'CRM Work Test', 'module_for' => 'admin']);
        $permission = Permission::query()->create([
            'module_id' => $module->id, 'permission_key' => 'crm-leads', 'name' => 'View Leads', 'action' => 'view', 'status' => true,
        ]);
        $role = Role::query()->create(['name' => 'Sales', 'slug' => 'sales', 'role_for' => 'admin', 'is_active' => true]);
        $role->permissions()->attach($permission);
        $staff->roles()->attach($role);
        $mine = $this->lead(['assigned_to' => $staff->id]);
        $this->lead(['assigned_to' => User::factory()->create()->id]);
        Sanctum::actingAs($staff);

        $this->getJson('/api/v1/admin/crm/today-work')
            ->assertOk()
            ->assertJsonPath('data.sections.new_leads.total', 1)
            ->assertJsonPath('data.sections.new_leads.items.0.id', $mine->id)
            ->assertJsonMissingPath('data.sections.overdue');
    }

    public function test_owner_is_alerted_once_then_managers_after_twice_the_time(): void
    {
        $manager = $this->superAdmin();
        $owner = User::factory()->create(['user_type' => 'admin', 'status' => 'active']);
        $lead = $this->lead(['assigned_to' => $owner->id, 'created_at' => now()->subMinutes(70)]);
        $updatedAt = $lead->refresh()->updated_at;

        $this->sendAlerts();
        $this->sendAlerts();

        $this->assertSame(1, $this->alertsFor($owner));
        $this->assertSame(0, $this->alertsFor($manager));
        $this->assertEquals($updatedAt, $lead->refresh()->updated_at);

        CrmLead::query()->whereKey($lead->id)->update(['created_at' => now()->subMinutes(130)]);
        $this->sendAlerts();
        $this->sendAlerts();

        $this->assertSame(1, $this->alertsFor($owner));
        $this->assertSame(1, $this->alertsFor($manager));
    }

    public function test_unassigned_lead_alerts_managers_straight_away(): void
    {
        $manager = $this->superAdmin();
        $this->lead(['created_at' => now()->subMinutes(70)]);

        $this->sendAlerts();

        $this->assertSame(1, $this->alertsFor($manager));
    }

    public function test_no_alert_for_contacted_recent_old_or_moved_leads_or_when_turned_off(): void
    {
        $owner = User::factory()->create(['user_type' => 'admin', 'status' => 'active']);
        $assigned = ['assigned_to' => $owner->id];
        $this->lead([...$assigned, 'created_at' => now()->subMinutes(10)]);
        $this->lead([...$assigned, 'created_at' => now()->subMinutes(70), 'last_contacted_at' => now()]);
        $this->lead([...$assigned, 'created_at' => now()->subMinutes(70), 'status' => 'contacted']);
        $this->lead([...$assigned, 'created_at' => now()->subDays(8)]);

        $this->sendAlerts();
        $this->assertSame(0, $this->alertsFor($owner));

        $this->lead([...$assigned, 'created_at' => now()->subMinutes(70)]);
        InstalledPackage::query()->where('slug', 'crm')->update(['settings' => ['automation' => ['first_response_alert_minutes' => 0]]]);
        $this->app->forgetInstance(CrmSettingsService::class);

        $this->sendAlerts();
        $this->assertSame(0, $this->alertsFor($owner));
    }

    public function test_imported_leads_do_not_flood_staff_with_alerts_but_stay_in_today_work(): void
    {
        $admin = $this->superAdmin();
        Sanctum::actingAs($admin);
        $importItem = new \ReflectionMethod(CrmLeadImportExportService::class, 'importItem');
        $result = $importItem->invoke(app(CrmLeadImportExportService::class), [
            'name' => 'Imported Lead',
            'phone' => '+8801700099999',
            'source' => 'website',
            'status' => 'new',
            'assigned_to' => $admin->id,
        ], 'skip', $admin);

        $this->assertSame('created', $result);
        $lead = CrmLead::query()->where('name', 'Imported Lead')->firstOrFail();
        $this->assertTrue($lead->metadata['imported']);
        CrmLead::query()->whereKey($lead->id)->update(['created_at' => now()->subMinutes(200)]);

        $this->sendAlerts();

        $this->assertSame(0, $this->alertsFor($admin));
        $this->getJson('/api/v1/admin/crm/today-work')
            ->assertOk()
            ->assertJsonPath('data.sections.new_leads.total', 1);
    }

    private function sendAlerts(): void
    {
        $this->app->forgetInstance(CrmFirstResponseAlertService::class);
        app(CrmFirstResponseAlertService::class)->sendDueAlerts();
    }

    private function alertsFor(User $user): int
    {
        return NotificationUser::query()
            ->where('user_id', $user->id)
            ->whereIn('notification_id', Notification::query()->where('type', 'crm_first_response_due')->select('id'))
            ->count();
    }

    private function lead(array $attributes = []): CrmLead
    {
        static $sequence = 0;
        $sequence++;

        $lead = new CrmLead;
        $lead->forceFill([
            'lead_code' => "LEAD-W{$sequence}",
            'name' => "Lead {$sequence}",
            'phone' => "+88017000000{$sequence}",
            'status' => 'new',
            ...$attributes,
        ])->save();

        return $lead;
    }

    private function followUp(CrmLead $lead, mixed $at): CrmFollowUp
    {
        return CrmFollowUp::query()->create([
            'follow_up_type' => 'call',
            'related_type' => $lead->getMorphClass(),
            'related_id' => $lead->id,
            'follow_up_at' => $at,
            'status' => 'pending',
        ]);
    }

    private function superAdmin(): User
    {
        $user = User::factory()->create(['user_type' => 'admin', 'status' => 'active']);
        $role = Role::query()->firstOrCreate(
            ['slug' => 'super-admin'],
            ['name' => 'Super Admin', 'role_for' => 'admin', 'is_active' => true],
        );
        $user->roles()->attach($role);

        return $user;
    }
}
