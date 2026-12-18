<?php

namespace Tests\Feature;

use App\Models\Module as AppModule;
use App\Models\Permission;
use App\Models\Role;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Route;
use Laravel\Sanctum\Sanctum;
use Modules\SupportTickets\Models\SupportTicket;
use Modules\SupportTickets\Providers\SupportTicketsServiceProvider;
use Modules\SupportTickets\Services\SupportTicketInboxBridge;
use Tests\TestCase;

class SupportTicketReportTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        $this->app->register(SupportTicketsServiceProvider::class);
        Artisan::call('migrate', [
            '--path' => 'Modules/SupportTickets/Database/Migrations',
            '--realpath' => false,
        ]);
        Route::middleware(['api', 'auth:sanctum'])
            ->prefix('api/v1/admin')
            ->group(base_path('Modules/SupportTickets/Routes/admin_api.php'));
    }

    public function test_report_permission_can_access_dedicated_report_without_full_ticket_list_access(): void
    {
        $viewer = $this->reportStaff();
        Sanctum::actingAs($viewer);

        $this->getJson('/api/v1/admin/support-tickets/reports')
            ->assertOk()
            ->assertJsonStructure(['data' => ['period', 'summary', 'by_status', 'by_category', 'staff_performance']]);

        $this->getJson('/api/v1/admin/support-tickets/dashboard')->assertForbidden();
    }

    public function test_report_metrics_use_selected_period_and_actual_resolver_staff(): void
    {
        $viewer = $this->reportStaff();
        $resolver = User::factory()->create(['name' => 'Resolving Staff']);
        $assigneeOnly = User::factory()->create(['name' => 'Assigned Only']);
        $from = now()->subDays(10)->startOfDay();
        $createdAt = now()->subDays(5)->startOfHour();

        $resolved = $this->ticket('Resolved in range');
        DB::table('support_tickets')->where('id', $resolved->id)->update([
            'status' => 'resolved',
            'created_at' => $createdAt,
            'updated_at' => $createdAt->copy()->addHours(4),
            'first_response_at' => $createdAt->copy()->addHour(),
            'resolved_at' => $createdAt->copy()->addHours(4),
            'updated_by' => $resolver->id,
        ]);
        $resolved->assignees()->attach([
            $resolver->id => ['assigned_by' => $viewer->id],
            $assigneeOnly->id => ['assigned_by' => $viewer->id],
        ]);

        $this->ticket('Open in range', ['created_at' => now()->subDays(2)]);
        $outside = $this->ticket('Outside range');
        DB::table('support_tickets')->where('id', $outside->id)->update([
            'created_at' => now()->subDays(60),
            'updated_at' => now()->subDays(60),
        ]);

        Sanctum::actingAs($viewer);
        $response = $this->getJson('/api/v1/admin/support-tickets/reports?'.http_build_query([
            'date_from' => $from->toDateString(),
            'date_to' => now()->toDateString(),
        ]))
            ->assertOk()
            ->assertJsonPath('data.summary.total', 2)
            ->assertJsonPath('data.summary.open', 1)
            ->assertJsonPath('data.summary.resolved', 1)
            ->assertJsonPath('data.summary.resolution_rate', 50)
            ->assertJsonPath('data.summary.avg_response_hours', 1)
            ->assertJsonPath('data.summary.avg_resolution_hours', 4)
            ->assertJsonPath('data.staff_performance.0.id', $resolver->id)
            ->assertJsonPath('data.staff_performance.0.resolved', 1);

        $staffIds = collect($response->json('data.staff_performance'))->pluck('id');
        $this->assertFalse($staffIds->contains($assigneeOnly->id));
    }

    public function test_report_query_count_stays_bounded_as_ticket_volume_grows(): void
    {
        $viewer = $this->reportStaff();
        SupportTicket::withoutEvents(function (): void {
            foreach (range(1, 40) as $number) {
                SupportTicket::query()->create([
                    'ticket_number' => "TKT-REPORT-{$number}",
                    'subject' => "Report volume {$number}",
                    'description' => 'Query-bound report fixture.',
                    'priority' => 'medium',
                    'status' => 'open',
                    'source' => 'manual',
                ]);
            }
        });

        Sanctum::actingAs($viewer);
        DB::flushQueryLog();
        DB::enableQueryLog();

        $this->getJson('/api/v1/admin/support-tickets/reports')->assertOk();

        $queries = collect(DB::getQueryLog())->pluck('query');
        $this->assertLessThanOrEqual(10, $queries->count(), 'Report queries must stay independent of ticket count.');
        $this->assertFalse($queries->contains(
            fn (string $query): bool => str_contains(strtolower($query), 'inbox_item_assignees')
        ));
    }

    private function ticket(string $subject, array $attributes = []): SupportTicket
    {
        $ticket = SupportTicket::query()->create([
            'subject' => $subject,
            'description' => 'Report test ticket.',
            'priority' => 'medium',
            'status' => 'open',
            'source' => 'manual',
            ...collect($attributes)->except(['created_at'])->all(),
        ]);

        app(SupportTicketInboxBridge::class)->ensure($ticket);

        if (isset($attributes['created_at'])) {
            DB::table('support_tickets')->where('id', $ticket->id)->update([
                'created_at' => $attributes['created_at'],
                'updated_at' => $attributes['created_at'],
            ]);
        }

        return $ticket;
    }

    private function reportStaff(): User
    {
        $module = AppModule::query()->create([
            'slug' => 'support-ticket-report-test',
            'name' => 'Support Ticket Report Test',
            'module_for' => 'admin',
        ]);
        $permission = Permission::query()->create([
            'module_id' => $module->id,
            'permission_key' => 'support-tickets-reports',
            'name' => 'Support Ticket Reports',
            'action' => 'view',
            'status' => true,
        ]);
        $role = Role::query()->create([
            'name' => 'Support Ticket Reporter',
            'slug' => 'support-ticket-reporter',
            'role_for' => 'admin',
            'is_active' => true,
        ]);
        $role->permissions()->attach($permission);
        $staff = User::factory()->create(['user_type' => 'admin']);
        $staff->roles()->attach($role);

        return $staff;
    }
}
