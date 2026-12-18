<?php

namespace Tests\Feature;

use App\Models\InstalledPackage;
use App\Models\Module as AppModule;
use App\Models\Notification;
use App\Models\Permission;
use App\Models\Role;
use App\Models\User;
use App\Services\NotificationService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Route;
use Laravel\Sanctum\Sanctum;
use Mockery;
use Modules\CRM\Database\Seeders\DefaultSettingsSeeder;
use Modules\CRM\Models\CrmFollowUp;
use Modules\CRM\Models\CrmLead;
use Modules\CRM\Services\CrmFollowUpReminderService;
use Modules\CRM\Services\CrmFollowUpStatusService;
use Modules\CRM\Services\CrmLeadAssignmentService;
use Tests\TestCase;

class CRMLeadApiTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        Artisan::call('migrate', [
            '--path' => 'Modules/CRM/Database/Migrations',
            '--realpath' => false,
        ]);
        $this->seed(DefaultSettingsSeeder::class);

        Route::middleware(['api', 'auth:sanctum'])
            ->prefix('api/v1/admin')
            ->group(base_path('Modules/CRM/Routes/admin_api.php'));
    }

    public function test_super_admin_can_create_and_list_crm_leads(): void
    {
        Sanctum::actingAs($this->superAdmin());

        $this->postJson('/api/v1/admin/crm/leads', [
            'name' => 'Amin Travel Desk',
            'email' => 'amin@example.com',
            'phone' => '+8801700000000',
            'whatsapp_number' => '+8801800000000',
            'company' => 'Amin Tours',
            'source' => 'website',
            'status' => 'qualified',
            'priority' => 'high',
            'estimated_value' => 25000,
            'expected_close_date' => '2026-06-01',
            'notes' => 'Interested in corporate visa support.',
        ])
            ->assertCreated()
            ->assertJsonPath('success', true)
            ->assertJsonPath('data.name', 'Amin Travel Desk')
            ->assertJsonPath('data.whatsapp_number', '+8801800000000');

        $this->getJson('/api/v1/admin/crm/leads?search=Amin&status=qualified')
            ->assertOk()
            ->assertJsonPath('success', true)
            ->assertJsonPath('data.items.0.name', 'Amin Travel Desk')
            ->assertJsonPath('data.meta.total', 1);
    }

    public function test_auto_assignment_uses_only_selected_active_permitted_staff_with_the_least_open_leads(): void
    {
        $module = AppModule::query()->create([
            'slug' => 'crm-test',
            'name' => 'CRM Test',
            'module_for' => 'admin',
        ]);
        $permission = Permission::query()->create([
            'module_id' => $module->id,
            'permission_key' => 'crm-leads',
            'name' => 'View CRM Leads',
            'action' => 'view',
            'status' => true,
        ]);
        $salesRole = Role::query()->create([
            'name' => 'CRM Sales',
            'slug' => 'crm-sales',
            'role_for' => 'admin',
            'is_active' => true,
        ]);
        $salesRole->permissions()->attach($permission);

        $busyStaff = User::factory()->create(['name' => 'Busy Staff']);
        $availableStaff = User::factory()->create(['name' => 'Available Staff']);
        $inactiveStaff = User::factory()->create(['name' => 'Inactive Staff', 'status' => 'inactive']);
        $staffWithoutPermission = User::factory()->create(['name' => 'No CRM Access']);
        $superAdmin = $this->superAdmin();

        $busyStaff->roles()->attach($salesRole);
        $availableStaff->roles()->attach($salesRole);
        $inactiveStaff->roles()->attach($salesRole);

        InstalledPackage::query()->create([
            'slug' => 'crm',
            'name' => 'CRM',
            'status' => InstalledPackage::STATUS_ENABLED,
            'settings' => [
                'general' => ['default_lead_status' => 'new'],
                'automation' => [
                    'auto_assignment_enabled' => true,
                    'eligible_staff_ids' => [
                        $busyStaff->id,
                        $availableStaff->id,
                        $inactiveStaff->id,
                        $staffWithoutPermission->id,
                        $superAdmin->id,
                    ],
                    'contact_form_leads_enabled' => true,
                    'contact_form_follow_up_hours' => 24,
                ],
                'notifications' => [
                    'follow_up_reminders_enabled' => true,
                    'follow_up_reminder_offset_minutes' => 60,
                ],
            ],
        ]);

        CrmLead::query()->create([
            'lead_code' => 'LEAD-BUSY-001',
            'name' => 'Existing Open Lead',
            'status' => 'new',
            'assigned_to' => $busyStaff->id,
        ]);

        $service = app(CrmLeadAssignmentService::class);

        $this->assertEqualsCanonicalizing(
            [$busyStaff->id, $availableStaff->id],
            collect($service->eligibleStaffOptions())->pluck('id')->all(),
        );
        $this->assertSame($availableStaff->id, $service->autoAssignLead());
        $this->assertSame([], $service->eligibleTeamOptions());
    }

    public function test_due_follow_up_sends_in_app_and_selected_external_channels_once(): void
    {
        $staff = User::factory()->create();
        $lead = CrmLead::query()->create([
            'lead_code' => 'LEAD-REMINDER-001',
            'name' => 'Reminder Lead',
            'status' => 'new',
            'assigned_to' => $staff->id,
        ]);
        $followUp = CrmFollowUp::query()->create([
            'follow_up_type' => 'call',
            'related_type' => $lead->getMorphClass(),
            'related_id' => $lead->id,
            'follow_up_at' => now()->addHour(),
            'status' => 'pending',
            'remind_at' => now()->subMinute(),
            'reminder_offset_minutes' => 60,
            'reminder_channels' => ['email'],
            'assigned_to' => $staff->id,
        ]);

        $notifications = Mockery::mock(NotificationService::class);
        $notifications->shouldReceive('sendToUser')
            ->once()
            ->withArgs(function (...$arguments) use ($followUp, $staff): bool {
                return $arguments[0] === $staff->id
                    && $arguments[1] === 'crm_follow_up_reminder'
                    && $arguments[10] === ['database', 'email']
                    && str_starts_with($arguments[11], "crm:follow-up:{$followUp->id}:reminder:");
            })
            ->andReturn(new Notification);

        $service = new CrmFollowUpReminderService($notifications, app(CrmFollowUpStatusService::class));

        $this->assertSame(1, $service->sendDueReminders());
        $this->assertNotNull($followUp->fresh()->reminder_sent_at);
        $this->assertSame(0, $service->sendDueReminders());
    }

    public function test_crm_lead_validation_rejects_invalid_status(): void
    {
        Sanctum::actingAs($this->superAdmin());

        $this->postJson('/api/v1/admin/crm/leads', [
            'name' => 'Invalid Status Lead',
            'source' => 'manual',
            'status' => 'unknown',
            'priority' => 'medium',
        ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['status']);
    }

    public function test_lead_permissions_scope_records_meta_and_profile_related_data(): void
    {
        $staff = $this->staffWithPermissions(['crm-leads']);
        $otherStaff = User::factory()->create();
        $assignedLead = CrmLead::query()->create([
            'lead_code' => 'LEAD-PERM-001',
            'name' => 'Assigned Lead',
            'status' => 'new',
            'tags' => ['assigned-tag'],
            'assigned_to' => $staff->id,
            'created_by' => $otherStaff->id,
        ]);
        CrmLead::query()->create([
            'lead_code' => 'LEAD-PERM-002',
            'name' => 'Created Lead',
            'status' => 'new',
            'tags' => ['created-tag'],
            'created_by' => $staff->id,
        ]);
        CrmLead::query()->create([
            'lead_code' => 'LEAD-PERM-003',
            'name' => 'Hidden Lead',
            'status' => 'new',
            'tags' => ['hidden-tag'],
            'assigned_to' => $otherStaff->id,
            'created_by' => $otherStaff->id,
        ]);
        CrmFollowUp::query()->create([
            'follow_up_type' => 'call',
            'related_type' => $assignedLead->getMorphClass(),
            'related_id' => $assignedLead->id,
            'follow_up_at' => now()->addDay(),
            'status' => 'pending',
            'assigned_to' => $staff->id,
        ]);

        Sanctum::actingAs($staff);

        $this->getJson('/api/v1/admin/crm/leads?per_page=20')
            ->assertOk()
            ->assertJsonPath('data.meta.total', 2);

        $meta = $this->getJson('/api/v1/admin/crm/meta?include_related_records=0&include_customer_profile=0&include_enabled_modules=0&include_settings=0&include_pipeline_stages=0&include_setting_options=0&include_staff=0&static_groups=tags')
            ->assertOk()
            ->json('data.static.tags');
        $tagValues = collect($meta)->pluck('value');

        $this->assertTrue($tagValues->contains('assigned-tag'));
        $this->assertTrue($tagValues->contains('created-tag'));
        $this->assertFalse($tagValues->contains('hidden-tag'));

        $this->getJson("/api/v1/admin/crm/leads/{$assignedLead->id}/profile")
            ->assertOk()
            ->assertJsonCount(0, 'data.related.follow_ups')
            ->assertJsonPath('data.analytics.follow_up_count', 0)
            ->assertJsonMissing(['type' => 'follow_up']);
    }

    public function test_lead_role_matrix_enforces_read_only_manager_and_conversion_permissions(): void
    {
        $readOnlyStaff = $this->staffWithPermissions(['crm-leads']);
        $otherStaff = User::factory()->create(['user_type' => 'admin']);
        $assignedLead = CrmLead::query()->create([
            'lead_code' => 'LEAD-ROLE-001',
            'name' => 'Read Only Lead',
            'phone' => '+8801700000001',
            'status' => 'new',
            'assigned_to' => $readOnlyStaff->id,
        ]);
        $hiddenLead = CrmLead::query()->create([
            'lead_code' => 'LEAD-ROLE-002',
            'name' => 'Manager Visible Lead',
            'phone' => '+8801700000002',
            'status' => 'new',
            'assigned_to' => $otherStaff->id,
        ]);

        Sanctum::actingAs($readOnlyStaff);
        $this->putJson("/api/v1/admin/crm/leads/{$assignedLead->id}", ['name' => 'Blocked Update'])
            ->assertForbidden();
        $this->deleteJson("/api/v1/admin/crm/leads/{$assignedLead->id}")
            ->assertForbidden();
        $this->postJson("/api/v1/admin/crm/leads/{$assignedLead->id}/convert", ['phone' => $assignedLead->phone])
            ->assertForbidden();
        $this->getJson("/api/v1/admin/crm/leads/{$hiddenLead->id}/profile")
            ->assertForbidden();

        $manager = $this->staffWithPermissions(['crm-leads', 'crm-leads-view-all', 'crm-leads-edit']);
        Sanctum::actingAs($manager);
        $this->getJson('/api/v1/admin/crm/leads?per_page=20')
            ->assertOk()
            ->assertJsonPath('data.meta.total', 2);
        $this->putJson("/api/v1/admin/crm/leads/{$hiddenLead->id}", ['name' => 'Manager Updated Lead'])
            ->assertOk()
            ->assertJsonPath('data.name', 'Manager Updated Lead');

        $converter = $this->staffWithPermissions(['crm-leads', 'crm-leads-convert']);
        $convertibleLead = CrmLead::query()->create([
            'lead_code' => 'LEAD-ROLE-003',
            'name' => 'Convertible Lead',
            'phone' => '+8801700000003',
            'status' => 'new',
            'assigned_to' => $converter->id,
        ]);
        Sanctum::actingAs($converter);
        $this->postJson("/api/v1/admin/crm/leads/{$convertibleLead->id}/convert", [
            'name' => $convertibleLead->name,
            'phone' => $convertibleLead->phone,
        ])
            ->assertOk()
            ->assertJsonPath('success', true);
        $this->assertNotNull($convertibleLead->fresh()->converted_at);
    }

    public function test_converted_leads_are_read_only_except_for_permanent_deletion(): void
    {
        $staff = $this->staffWithPermissions([
            'crm-leads',
            'crm-leads-edit',
            'crm-leads-delete',
        ]);
        $convertedLead = CrmLead::query()->create([
            'lead_code' => 'LEAD-LOCKED-001',
            'name' => 'Converted Lead',
            'status' => 'converted',
            'converted_at' => now(),
            'assigned_to' => $staff->id,
        ]);
        $activeLead = CrmLead::query()->create([
            'lead_code' => 'LEAD-ACTIVE-001',
            'name' => 'Active Lead',
            'status' => 'new',
            'assigned_to' => $staff->id,
        ]);
        $directDeleteLead = CrmLead::query()->create([
            'lead_code' => 'LEAD-LOCKED-DELETE-001',
            'name' => 'Converted Lead To Delete',
            'status' => 'converted',
            'converted_at' => now(),
            'assigned_to' => $staff->id,
        ]);

        Sanctum::actingAs($staff);
        $this->putJson("/api/v1/admin/crm/leads/{$convertedLead->id}", ['name' => 'Blocked'])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['lead']);
        $this->deleteJson("/api/v1/admin/crm/leads/{$directDeleteLead->id}")
            ->assertOk();
        $this->assertDatabaseMissing('crm_leads', ['id' => $directDeleteLead->id]);
        $this->postJson('/api/v1/admin/crm/leads/reorder', [
            'leads' => [[
                'id' => $convertedLead->id,
                'status' => 'new',
                'sort_order' => 1,
            ]],
        ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['leads']);
        $this->postJson('/api/v1/admin/crm/leads/bulk-actions', [
            'action' => 'delete',
            'selection' => ['mode' => 'ids', 'ids' => [$convertedLead->id, $activeLead->id]],
            'values' => [],
        ])
            ->assertOk()
            ->assertJsonPath('data.processed_count', 2)
            ->assertJsonPath('data.skipped_count', 0);

        $this->assertDatabaseMissing('crm_leads', ['id' => $convertedLead->id]);
        $this->assertDatabaseMissing('crm_leads', ['id' => $activeLead->id]);
    }

    public function test_lead_list_query_count_stays_bounded_with_many_rows(): void
    {
        $admin = $this->superAdmin();

        foreach (range(1, 30) as $index) {
            CrmLead::query()->create([
                'lead_code' => sprintf('LEAD-PERF-%03d', $index),
                'name' => "Performance Lead {$index}",
                'status' => 'new',
                'assigned_to' => $admin->id,
            ]);
        }

        Sanctum::actingAs($admin);
        DB::flushQueryLog();
        DB::enableQueryLog();

        $response = $this->getJson('/api/v1/admin/crm/leads?per_page=30')
            ->assertOk()
            ->assertJsonCount(30, 'data.items')
            ->assertJsonPath('data.summary.all_leads', 30)
            ->assertJsonPath('data.summary.total_leads', 30)
            ->assertJsonPath('data.summary.active_pipeline', 30);

        $queries = collect(DB::getQueryLog());
        DB::disableQueryLog();
        $selectQueries = $queries->filter(
            fn (array $query): bool => str_starts_with(strtolower(ltrim($query['query'])), 'select')
        );

        $this->assertLessThanOrEqual(12, $selectQueries->count(), $selectQueries->pluck('query')->implode("\n"));
        $this->assertFalse($selectQueries->contains(
            fn (array $query): bool => str_contains(strtolower($query['query']), 'pragma_table_info')
                || str_contains(strtolower($query['query']), 'information_schema')
        ));
        $response->assertJsonPath('success', true);
    }

    public function test_consolidated_lead_profile_analytics_remain_correct(): void
    {
        $admin = $this->superAdmin();
        $lead = CrmLead::query()->create([
            'lead_code' => 'LEAD-ANALYTICS-001',
            'name' => 'Analytics Lead',
            'status' => 'new',
            'assigned_to' => $admin->id,
        ]);

        foreach ([
            ['status' => 'pending', 'follow_up_at' => now()->addDay()],
            ['status' => 'missed', 'follow_up_at' => now()->subDay()],
            ['status' => 'completed', 'follow_up_at' => now()->subDays(2)],
        ] as $index => $data) {
            CrmFollowUp::query()->create([
                'follow_up_type' => 'call',
                'related_type' => $lead->getMorphClass(),
                'related_id' => $lead->id,
                'description' => "Follow-up {$index}",
                'assigned_to' => $admin->id,
                ...$data,
            ]);
        }

        Sanctum::actingAs($admin);
        $this->getJson("/api/v1/admin/crm/leads/{$lead->id}/profile")
            ->assertOk()
            ->assertJsonPath('data.analytics.follow_up_count', 3)
            ->assertJsonPath('data.analytics.pending_follow_up_count', 1)
            ->assertJsonPath('data.analytics.missed_follow_up_count', 1)
            ->assertJsonPath('data.analytics.completed_follow_up_count', 1)
            ->assertJsonPath('data.analytics.overdue_follow_up_count', 0)
            ->assertJsonPath('data.analytics.follow_up_status_counts.pending', 1)
            ->assertJsonPath('data.analytics.follow_up_status_counts.missed', 1)
            ->assertJsonPath('data.analytics.follow_up_status_counts.completed', 1)
            ->assertJson(fn ($json) => $json->whereType('data.analytics.next_follow_up_at', 'string')->etc());
    }

    private function staffWithPermissions(array $permissionKeys): User
    {
        static $sequence = 0;

        $sequence++;
        $module = AppModule::query()->firstOrCreate(
            ['slug' => 'crm-permission-test'],
            ['name' => 'CRM Permission Test', 'module_for' => 'admin']
        );
        $role = Role::query()->create([
            'name' => "CRM Permission Test Staff {$sequence}",
            'slug' => "crm-permission-test-staff-{$sequence}",
            'role_for' => 'admin',
            'is_active' => true,
        ]);

        foreach ($permissionKeys as $permissionKey) {
            $permission = Permission::query()->firstOrCreate(
                ['permission_key' => $permissionKey],
                [
                    'module_id' => $module->id,
                    'name' => str($permissionKey)->headline()->toString(),
                    'action' => 'view',
                    'status' => true,
                ]
            );
            $role->permissions()->attach($permission);
        }

        $staff = User::factory()->create(['user_type' => 'admin']);
        $staff->roles()->attach($role);

        return $staff;
    }

    private function superAdmin(): User
    {
        $user = User::factory()->create();
        $role = Role::create([
            'name' => 'Super Admin',
            'slug' => 'super-admin',
            'role_for' => 'admin',
            'is_active' => true,
        ]);

        $user->roles()->attach($role);

        return $user;
    }
}
