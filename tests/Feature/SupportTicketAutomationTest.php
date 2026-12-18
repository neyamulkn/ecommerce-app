<?php

namespace Tests\Feature;

use App\Models\Notification;
use App\Models\User;
use App\Services\NotificationService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\DB;
use Mockery;
use Modules\SupportTickets\Models\SupportTicket;
use Modules\SupportTickets\Providers\SupportTicketsServiceProvider;
use Modules\SupportTickets\Services\SupportTicketActivityService;
use Modules\SupportTickets\Services\SupportTicketAssignmentService;
use Modules\SupportTickets\Services\SupportTicketInboxBridge;
use Modules\SupportTickets\Services\SupportTicketNotificationService;
use Modules\SupportTickets\Services\SupportTicketSettingsService;
use Tests\TestCase;

class SupportTicketAutomationTest extends TestCase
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
    }

    public function test_failed_sla_notification_releases_claim_for_next_run(): void
    {
        $ticket = $this->ticket([
            'first_response_due_at' => now()->subMinute(),
            'due_at' => now()->addDay(),
        ]);
        $activities = Mockery::mock(SupportTicketActivityService::class);
        $activities->shouldReceive('record')->once();
        $notifications = Mockery::mock(SupportTicketNotificationService::class);
        $notifications->shouldReceive('slaBreached')->twice()->andReturn(false, true);
        $this->app->instance(SupportTicketActivityService::class, $activities);
        $this->app->instance(SupportTicketNotificationService::class, $notifications);

        $this->artisan('support-tickets:process-sla')->assertExitCode(1);
        $this->assertNull($ticket->fresh()->first_response_breached_at);

        $this->artisan('support-tickets:process-sla')->assertExitCode(0);
        $this->assertNotNull($ticket->fresh()->first_response_breached_at);
    }

    public function test_auto_close_uses_resolved_at_instead_of_unrelated_updated_at(): void
    {
        $oldResolution = $this->ticket(['status' => 'resolved']);
        $recentResolution = $this->ticket(['status' => 'resolved']);
        DB::table('support_tickets')->where('id', $oldResolution->id)->update([
            'resolved_at' => now()->subDays(8),
            'updated_at' => now(),
        ]);
        DB::table('support_tickets')->where('id', $recentResolution->id)->update([
            'resolved_at' => now(),
            'updated_at' => now()->subDays(10),
        ]);

        $settings = Mockery::mock(SupportTicketSettingsService::class);
        $settings->shouldReceive('value')->once()->with('general.auto_close_days', 7)->andReturn(7);
        $activities = Mockery::mock(SupportTicketActivityService::class);
        $activities->shouldReceive('record')->once();
        $notifications = Mockery::mock(SupportTicketNotificationService::class);
        $notifications->shouldReceive('statusChanged')->once()->andReturn(true);
        $this->app->instance(SupportTicketSettingsService::class, $settings);
        $this->app->instance(SupportTicketActivityService::class, $activities);
        $this->app->instance(SupportTicketNotificationService::class, $notifications);

        $this->artisan('support-tickets:auto-close')->assertExitCode(0);

        $this->assertSame('closed', $oldResolution->fresh()->status);
        $this->assertSame('resolved', $recentResolution->fresh()->status);
        $this->assertDatabaseHas('support_ticket_replies', [
            'ticket_id' => $oldResolution->id,
            'author_type' => 'system',
            'type' => 'status_change',
        ]);
    }

    public function test_failed_auto_close_notification_rolls_back_and_retries_later(): void
    {
        $ticket = $this->ticket(['status' => 'resolved']);
        DB::table('support_tickets')->where('id', $ticket->id)->update([
            'resolved_at' => now()->subDays(8),
            'updated_at' => now()->subDays(8),
        ]);

        $settings = Mockery::mock(SupportTicketSettingsService::class);
        $settings->shouldReceive('value')->once()->andReturn(7);
        $activities = Mockery::mock(SupportTicketActivityService::class);
        $activities->shouldReceive('record')->once();
        $notifications = Mockery::mock(SupportTicketNotificationService::class);
        $notifications->shouldReceive('statusChanged')->once()->andReturn(false);
        $this->app->instance(SupportTicketSettingsService::class, $settings);
        $this->app->instance(SupportTicketActivityService::class, $activities);
        $this->app->instance(SupportTicketNotificationService::class, $notifications);

        $this->artisan('support-tickets:auto-close')->assertExitCode(1);

        $this->assertSame('resolved', $ticket->fresh()->status);
        $this->assertDatabaseMissing('support_ticket_replies', [
            'ticket_id' => $ticket->id,
            'author_type' => 'system',
            'type' => 'status_change',
        ]);
    }

    public function test_sla_batch_eager_loads_assignees_once(): void
    {
        $creator = User::factory()->create();
        $assignee = User::factory()->create();

        foreach (range(1, 12) as $number) {
            $ticket = SupportTicket::query()->create([
                'subject' => "SLA query test {$number}",
                'description' => 'Batch query fixture.',
                'priority' => 'medium',
                'status' => 'open',
                'source' => 'manual',
                'created_by' => $creator->id,
                'first_response_due_at' => now()->subMinute(),
                'due_at' => now()->addDay(),
            ]);
            app(SupportTicketInboxBridge::class)->ensure($ticket);
            $ticket->assignees()->attach($assignee->id, ['assigned_by' => $creator->id]);
        }

        $settings = Mockery::mock(SupportTicketSettingsService::class);
        $settings->shouldReceive('value')->with('notifications.overdue', false)->times(12)->andReturn(true);
        $settings->shouldReceive('value')->with('automation.eligible_staff_ids', [])->once()->andReturn([$assignee->id]);
        $assignment = Mockery::mock(SupportTicketAssignmentService::class);
        $assignment->shouldNotReceive('eligibleStaffOptions');
        $coreNotifications = Mockery::mock(NotificationService::class);
        $coreNotifications->shouldReceive('send')->times(12)->andReturnUsing(fn (): Notification => new Notification);
        $activities = Mockery::mock(SupportTicketActivityService::class);
        $activities->shouldReceive('record')->times(12);
        $notifications = new SupportTicketNotificationService($coreNotifications, $settings, $assignment);
        $this->app->instance(SupportTicketActivityService::class, $activities);
        $this->app->instance(SupportTicketNotificationService::class, $notifications);

        DB::flushQueryLog();
        DB::enableQueryLog();
        $this->artisan('support-tickets:process-sla')->assertExitCode(0);

        $assigneeQueries = collect(DB::getQueryLog())
            ->pluck('query')
            ->filter(fn (string $query): bool => str_contains(strtolower($query), 'inbox_item_assignees'));

        $this->assertCount(1, $assigneeQueries, 'SLA assignees should be eager-loaded once per chunk.');
    }

    private function ticket(array $attributes = []): SupportTicket
    {
        $creator = User::factory()->create();

        $ticket = SupportTicket::query()->create([
            'subject' => 'Automation test ticket',
            'description' => 'Automation behavior test.',
            'priority' => 'medium',
            'status' => 'open',
            'source' => 'manual',
            'created_by' => $creator->id,
            ...$attributes,
        ]);

        app(SupportTicketInboxBridge::class)->ensure($ticket);

        return $ticket->refresh();
    }
}
