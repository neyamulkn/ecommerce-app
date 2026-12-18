<?php

namespace Tests\Feature;

use App\Events\NotificationDeliveryStatusChanged;
use App\Events\ShortLinkClicked;
use App\Http\Controllers\PublicShortLinkController;
use App\Models\CommunicationAccount;
use App\Models\Customer;
use App\Models\InstalledPackage;
use App\Models\Notification;
use App\Models\NotificationDelivery;
use App\Models\QueueFeatureSetting;
use App\Models\QueueGlobalSetting;
use App\Models\QueueWorkerHeartbeat;
use App\Models\ShortLink;
use App\Models\User;
use App\Services\NotificationService;
use App\Services\Packages\PackageStatusService;
use App\Services\Queue\QueueSettingsCacheService;
use App\Services\ShortLinks\ShortLinkService;
use App\Services\SiteSettingService;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Event;
use Illuminate\Support\Facades\Queue;
use Illuminate\Support\Facades\Route;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Facades\Validator;
use Illuminate\Support\Facades\View;
use Illuminate\Validation\ValidationException;
use Modules\Marketing\Console\DispatchDueCampaigns;
use Modules\Marketing\Http\Controllers\MarketingEmailTrackingController;
use Modules\Marketing\Http\Controllers\MarketingUnsubscribeController;
use Modules\Marketing\Http\Requests\SaveCampaignRequest;
use Modules\Marketing\Http\Requests\UpdateMarketingSettingsRequest;
use Modules\Marketing\Http\Resources\MarketingCampaignResource;
use Modules\Marketing\Jobs\DispatchMarketingCampaign;
use Modules\Marketing\Jobs\ProcessMarketingCampaignBatch;
use Modules\Marketing\Listeners\RecordMarketingShortLinkClick;
use Modules\Marketing\Listeners\UpdateCampaignDeliveryStatus;
use Modules\Marketing\Models\MarketingAudience;
use Modules\Marketing\Models\MarketingCampaign;
use Modules\Marketing\Services\MarketingAudienceService;
use Modules\Marketing\Services\MarketingCampaignProgressService;
use Modules\Marketing\Services\MarketingCampaignReadinessService;
use Modules\Marketing\Services\MarketingCampaignService;
use Modules\Marketing\Services\MarketingEmailTrackingService;
use Modules\Marketing\Services\MarketingMessageContentService;
use Modules\Marketing\Services\MarketingReportService;
use Modules\Marketing\Services\MarketingSettingsService;
use Modules\Marketing\Services\MarketingUnsubscribeService;
use Tests\TestCase;

class MarketingCampaignServiceTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        Artisan::call('migrate', [
            '--path' => 'Modules/Marketing/Database/Migrations',
            '--realpath' => false,
        ]);
    }

    public function test_campaign_readiness_reports_channels_worker_and_scheduler_independently(): void
    {
        config(['queue.default' => 'database']);
        $user = User::factory()->create();
        $this->emailSender($user);
        QueueGlobalSetting::current()->update([
            'async_enabled' => true,
            'maintenance_mode' => false,
        ]);
        QueueWorkerHeartbeat::query()->create([
            'worker_name' => 'marketing-test-worker',
            'queue_connection' => 'database',
            'queues' => ['bulk'],
            'last_seen_at' => now(),
            'status' => 'online',
        ]);
        Cache::put('queue_manager.scheduler_heartbeat', now()->toISOString(), now()->addMinutes(5));

        $readiness = app(MarketingCampaignReadinessService::class)->status();

        $this->assertTrue(data_get($readiness, 'channels.email.configured'));
        $this->assertFalse(data_get($readiness, 'channels.sms.configured'));
        $this->assertFalse(data_get($readiness, 'channels.whatsapp.configured'));
        $this->assertTrue(data_get($readiness, 'queue.ready'));
        $this->assertTrue(data_get($readiness, 'scheduler.ready'));
    }

    public function test_duplicate_keeps_the_selected_channel_and_resets_delivery_state(): void
    {
        $user = User::factory()->create();
        $campaign = $this->campaign($user, [
            'status' => 'completed',
            'recipient_count' => 30,
            'sent_count' => 28,
            'failed_count' => 2,
        ]);
        $campaign->channels()->createMany([
            ['channel' => 'email', 'subject' => 'Offer', 'content' => 'Email offer', 'is_enabled' => true],
        ]);

        $copy = app(MarketingCampaignService::class)->duplicate($campaign, $user->id);

        $this->assertSame('draft', $copy->status);
        $this->assertSame(0, $copy->recipient_count);
        $this->assertSame(0, $copy->sent_count);
        $this->assertSame(['email'], $copy->channels->pluck('channel')->all());
    }

    public function test_summary_uses_audience_estimate_until_recipients_are_snapshotted(): void
    {
        $user = User::factory()->create();
        $draft = $this->campaign($user, ['recipient_count' => 0]);
        $launched = $this->campaign($user, ['recipient_count' => 35, 'sent_count' => 30]);

        $summary = app(MarketingCampaignService::class)->summary();

        $this->assertSame(2, $summary['total_campaigns']);
        $this->assertSame($draft->audience->estimated_count + 35, $summary['planned_reach']);
        $this->assertSame(30, $summary['recipients_sent']);
    }

    public function test_active_campaign_can_be_paused(): void
    {
        $user = User::factory()->create();
        $campaign = $this->campaign($user, [
            'status' => 'processing',
            'scheduled_at' => now()->addHour(),
            'recipient_count' => 2,
        ]);
        $recipient = $campaign->recipients()->create([
            'source_type' => 'customers',
            'source_id' => 1,
            'name' => 'Waiting Customer',
            'status' => 'batched',
            'queued_at' => now(),
        ]);
        $queuedRecipient = $campaign->recipients()->create([
            'source_type' => 'customers',
            'source_id' => 2,
            'name' => 'Queued Customer',
            'status' => 'queued',
            'queued_at' => now(),
        ]);
        $notification = Notification::query()->create([
            'type' => 'marketing_campaign',
            'idempotency_key' => "marketing:{$campaign->id}:recipient:{$queuedRecipient->id}:channel:email",
            'title' => 'Pending campaign email',
            'notifiable_type' => MarketingCampaign::class,
            'notifiable_id' => $campaign->id,
            'data' => [
                'campaign_id' => $campaign->id,
                'marketing_recipient_id' => $queuedRecipient->id,
            ],
            'channel' => 'email',
        ]);
        $delivery = NotificationDelivery::query()->create([
            'notification_id' => $notification->id,
            'channel' => 'email',
            'status' => NotificationDelivery::STATUS_PENDING,
        ]);

        $paused = app(MarketingCampaignService::class)->pause($campaign, $user->id);

        $this->assertSame('paused', $paused->status);
        $this->assertSame('pending', $recipient->refresh()->status);
        $this->assertNull($recipient->queued_at);
        $this->assertSame('queued', $queuedRecipient->refresh()->status);
        $this->assertNotNull($queuedRecipient->queued_at);
        $this->assertModelExists($notification);
        $this->assertModelExists($delivery);

        $queuedRecipient->update(['status' => 'sent', 'sent_at' => now()]);
        app(MarketingCampaignProgressService::class)->refresh($paused);
        $pausedReport = app(MarketingReportService::class)->reports([
            'campaign_id' => $campaign->id,
        ]);

        $this->assertSame('paused', $campaign->refresh()->status);
        $this->assertSame(1, $campaign->sent_count);
        $this->assertSame(1, $pausedReport['summary']['sent']);
        $this->assertSame(1, $pausedReport['summary']['remaining']);
    }

    public function test_paused_campaign_with_a_past_schedule_resumes_immediately(): void
    {
        $this->travelTo(Carbon::parse('2026-08-31 12:00:00', 'UTC'));
        config(['queue.default' => 'database']);
        Queue::fake();
        $this->enableMarketingQueue();
        $user = User::factory()->create();
        CommunicationAccount::query()->create([
            'label' => 'Marketing email',
            'channel' => 'email',
            'provider' => 'smtp',
            'is_active' => true,
            'health_status' => 'healthy',
            'created_by' => $user->id,
            'updated_by' => $user->id,
        ]);
        $campaign = $this->campaign($user, [
            'status' => 'paused',
            'scheduled_at' => now()->subHour(),
            'started_at' => now()->subHours(2),
        ]);
        $campaign->channels()->create([
            'channel' => 'email',
            'subject' => 'Resume campaign',
            'content' => 'Hello {{customer_name}}',
            'is_enabled' => true,
        ]);

        $resumed = app(MarketingCampaignService::class)->launch($campaign, $user->id);

        $this->assertSame('queued', $resumed->status);
        Queue::assertPushed(
            DispatchMarketingCampaign::class,
            fn (DispatchMarketingCampaign $job): bool => $job->campaignId === $campaign->id,
        );
    }

    public function test_delivery_status_updates_campaign_sent_and_remaining_counts(): void
    {
        $user = User::factory()->create();
        $campaign = $this->campaign($user, [
            'status' => 'processing',
            'recipient_count' => 1,
            'started_at' => now(),
        ]);
        $recipient = $campaign->recipients()->create([
            'source_type' => 'customers',
            'source_id' => 501,
            'email' => 'delivered@example.test',
            'status' => 'queued',
            'queued_at' => now(),
        ]);
        $notification = Notification::query()->create([
            'type' => 'marketing_campaign',
            'idempotency_key' => "marketing:{$campaign->id}:recipient:{$recipient->id}:channel:email",
            'title' => 'Tracked delivery',
            'message' => 'Campaign message',
            'data' => [
                'campaign_id' => $campaign->id,
                'marketing_recipient_id' => $recipient->id,
            ],
            'channel' => 'email',
        ]);
        $delivery = NotificationDelivery::query()->create([
            'notification_id' => $notification->id,
            'channel' => 'email',
            'status' => NotificationDelivery::STATUS_SENT,
            'sent_at' => now(),
        ]);

        app(UpdateCampaignDeliveryStatus::class)->handle(
            new NotificationDeliveryStatusChanged($delivery->id, NotificationDelivery::STATUS_SENT),
        );

        $campaign->refresh();
        $this->assertSame('sent', $recipient->refresh()->status);
        $this->assertSame('completed', $campaign->status);
        $this->assertSame(1, $campaign->sent_count);
        $this->assertSame(0, $campaign->failed_count);
        $this->assertSame(0, $campaign->recipient_count - $campaign->sent_count - $campaign->failed_count);
    }

    public function test_scheduler_queues_only_due_campaigns_and_never_runs_future_campaigns_early(): void
    {
        config(['queue.default' => 'database']);
        Queue::fake();
        $this->enableMarketingQueue();
        $user = User::factory()->create();
        $due = $this->campaign($user, [
            'status' => 'scheduled',
            'scheduled_at' => now()->subMinute(),
        ]);
        $future = $this->campaign($user, [
            'status' => 'scheduled',
            'scheduled_at' => now()->addHour(),
        ]);

        app(DispatchDueCampaigns::class)->handle();

        $this->assertSame('queued', $due->refresh()->status);
        $this->assertSame('scheduled', $future->refresh()->status);
        Queue::assertPushed(
            DispatchMarketingCampaign::class,
            fn (DispatchMarketingCampaign $job): bool => $job->campaignId === $due->id,
        );
        Queue::assertNotPushed(
            DispatchMarketingCampaign::class,
            fn (DispatchMarketingCampaign $job): bool => $job->campaignId === $future->id,
        );
        (new DispatchMarketingCampaign($future->id))->handle(
            app(MarketingCampaignService::class),
            app(MarketingCampaignProgressService::class),
        );

        $this->assertSame('scheduled', $future->refresh()->status);
        $this->assertSame(0, $future->recipients()->count());
    }

    public function test_campaign_dispatcher_respects_the_daily_customer_limit_and_reschedules_remaining_recipients(): void
    {
        config(['queue.default' => 'database']);
        Queue::fake();
        $user = User::factory()->create();
        $this->emailSender($user);
        $campaign = $this->campaign($user, [
            'status' => 'queued',
            'daily_recipient_limit' => 120,
        ]);
        $campaign->channels()->create(['channel' => 'email', 'content' => 'Hello {{customer_name}}', 'is_enabled' => true]);
        $campaign->recipients()->createMany(collect(range(1, 205))->map(fn (int $number): array => [
            'source_type' => 'customers',
            'source_id' => $number,
            'name' => 'Customer '.$number,
            'email' => "customer{$number}@example.test",
            'status' => 'pending',
        ])->all());
        $this->enableMarketingQueue();

        (new DispatchMarketingCampaign($campaign->id))->handle(
            app(MarketingCampaignService::class),
            app(MarketingCampaignProgressService::class),
        );

        Queue::assertPushed(ProcessMarketingCampaignBatch::class, 2);
        Queue::assertPushed(ProcessMarketingCampaignBatch::class, fn (ProcessMarketingCampaignBatch $job): bool => count($job->recipientIds) === 100);
        Queue::assertPushed(ProcessMarketingCampaignBatch::class, fn (ProcessMarketingCampaignBatch $job): bool => count($job->recipientIds) === 20);
        $this->assertSame(120, $campaign->recipients()->where('status', 'batched')->count());
        $this->assertSame(85, $campaign->recipients()->where('status', 'pending')->count());
        $this->assertSame('processing', $campaign->refresh()->status);

        $campaign->recipients()->where('status', 'batched')->update(['status' => 'sent']);
        app(MarketingCampaignProgressService::class)->refresh($campaign);

        $this->assertSame('scheduled', $campaign->refresh()->status);
        $this->assertTrue($campaign->scheduled_at->isFuture());
    }

    public function test_hourly_limit_reduces_a_hundred_recipient_batch_to_the_available_capacity(): void
    {
        config(['queue.default' => 'database']);
        Queue::fake();
        $user = User::factory()->create();
        $this->emailSender($user);
        $campaign = $this->campaign($user, [
            'status' => 'queued',
            'daily_recipient_limit' => 500,
            'hourly_recipient_limit' => 50,
        ]);
        $campaign->channels()->create([
            'channel' => 'email',
            'content' => 'Hello {{customer_name}}',
            'is_enabled' => true,
        ]);
        $campaign->recipients()->createMany(collect(range(1, 205))->map(fn (int $number): array => [
            'source_type' => 'customers',
            'source_id' => $number,
            'name' => 'Hourly Customer '.$number,
            'email' => "hourly{$number}@example.test",
            'status' => 'pending',
        ])->all());
        $this->enableMarketingQueue();

        (new DispatchMarketingCampaign($campaign->id))->handle(
            app(MarketingCampaignService::class),
            app(MarketingCampaignProgressService::class),
        );

        Queue::assertPushed(ProcessMarketingCampaignBatch::class, 1);
        Queue::assertPushed(
            ProcessMarketingCampaignBatch::class,
            fn (ProcessMarketingCampaignBatch $job): bool => count($job->recipientIds) === 50,
        );
        $this->assertSame(50, $campaign->recipients()->where('status', 'batched')->count());
        $this->assertSame(155, $campaign->recipients()->where('status', 'pending')->count());
        $this->assertSame('processing', $campaign->refresh()->status);
    }

    public function test_daily_customer_frequency_limit_defers_later_campaign_until_next_day(): void
    {
        $this->travelTo(Carbon::parse('2026-08-31 12:00:00', 'UTC'));
        SiteSettingService::updateOrCreate('site_settings', ['business_timezone' => 'UTC']);
        SiteSettingService::forgetCache('site_settings');
        $settings = require base_path('Modules/Marketing/Config/settings.php');
        $settings['sending']['daily_frequency_limit'] = 1;
        $settings['sending']['sending_hours_enabled'] = false;
        InstalledPackage::updateOrCreate(['slug' => 'marketing'], [
            'name' => 'Marketing',
            'status' => InstalledPackage::STATUS_ENABLED,
            'settings' => $settings,
        ]);

        $user = User::factory()->create();
        $earlierCampaign = $this->campaign($user, ['status' => 'processing']);
        $earlierCampaign->recipients()->create([
            'source_type' => 'customers',
            'source_id' => 950,
            'name' => 'Reserved Customer',
            'email' => 'reserved@example.test',
            'status' => 'batched',
            'queued_at' => now()->subMinute(),
        ]);
        $campaign = $this->campaign($user, [
            'status' => 'processing',
            'recipient_count' => 1,
            'started_at' => now(),
        ]);
        $campaign->channels()->create([
            'channel' => 'email',
            'subject' => 'Deferred campaign',
            'content' => 'Hello {{customer_name}}',
            'is_enabled' => true,
        ]);
        $recipient = $campaign->recipients()->create([
            'source_type' => 'customers',
            'source_id' => 950,
            'name' => 'Deferred Customer',
            'email' => 'reserved@example.test',
            'status' => 'batched',
            'queued_at' => now(),
        ]);

        (new ProcessMarketingCampaignBatch($campaign->id, [$recipient->id]))->handle(
            app(MarketingSettingsService::class),
            app(MarketingMessageContentService::class),
            app(NotificationService::class),
            app(MarketingCampaignProgressService::class),
            app(MarketingEmailTrackingService::class),
            app(MarketingUnsubscribeService::class),
        );

        $recipient->refresh();
        $campaign->refresh();
        $report = app(MarketingReportService::class)->reports(['campaign_id' => $campaign->id]);

        $this->assertSame('pending', $recipient->status);
        $this->assertSame('2026-09-01T09:00:00+00:00', $recipient->available_at->toIso8601String());
        $this->assertSame('scheduled', $campaign->status);
        $this->assertSame('2026-09-01T09:00:00+00:00', $campaign->scheduled_at->toIso8601String());
        $this->assertSame(0, $campaign->failed_count);
        $this->assertSame(1, $report['summary']['remaining']);
        $this->assertSame(1, $report['recipient_statuses']['pending']);
    }

    public function test_campaign_request_accepts_exactly_one_channel(): void
    {
        $payload = [
            'name' => 'Single channel campaign',
            'objective' => 'announcement',
            'audience_id' => 1,
            'channels' => [
                ['channel' => 'email', 'subject' => 'Update', 'content' => 'Email update'],
                ['channel' => 'sms', 'content' => 'SMS update'],
            ],
        ];

        $validator = Validator::make($payload, (new SaveCampaignRequest)->rules());

        $this->assertTrue($validator->errors()->has('channels'));
    }

    public function test_campaign_auto_select_locks_the_marketing_default_sender(): void
    {
        $user = User::factory()->create();
        $secondary = $this->emailSender($user, ['label' => 'Secondary sender']);
        $default = $this->emailSender($user, [
            'label' => 'Marketing default',
            'is_default_marketing' => true,
            'priority' => 200,
        ]);
        $campaign = $this->campaign($user);
        $campaign->channels()->create([
            'channel' => 'email',
            'content' => 'Hello {{customer_name}}',
            'is_enabled' => true,
        ]);

        $resolved = app(MarketingCampaignService::class)->lockSender($campaign);

        $this->assertNotSame($secondary->id, $resolved?->id);
        $this->assertSame($default->id, $resolved?->id);
        $this->assertSame(
            $default->id,
            data_get($campaign->refresh()->tracking, 'resolved_sender_accounts.email'),
        );
    }

    public function test_campaign_manual_sender_remains_fixed(): void
    {
        $user = User::factory()->create();
        $selected = $this->emailSender($user, ['label' => 'Selected sender']);
        $this->emailSender($user, [
            'label' => 'Marketing default',
            'is_default_marketing' => true,
        ]);
        $campaign = $this->campaign($user, [
            'tracking' => ['sender_accounts' => ['email' => $selected->id]],
        ]);
        $campaign->channels()->create([
            'channel' => 'email',
            'content' => 'Hello {{customer_name}}',
            'is_enabled' => true,
        ]);

        $resolved = app(MarketingCampaignService::class)->lockSender($campaign);

        $this->assertSame($selected->id, $resolved?->id);
        $this->assertSame(
            $selected->id,
            data_get($campaign->refresh()->tracking, 'resolved_sender_accounts.email'),
        );
    }

    public function test_campaign_auto_select_uses_an_available_sender_when_the_default_is_full(): void
    {
        $user = User::factory()->create();
        $default = $this->emailSender($user, [
            'label' => 'Full marketing default',
            'is_default_marketing' => true,
            'hourly_limit' => 1,
        ]);
        $available = $this->emailSender($user, ['label' => 'Available sender']);
        $notification = Notification::query()->create(['type' => 'test', 'title' => 'Used capacity']);
        NotificationDelivery::query()->create([
            'notification_id' => $notification->id,
            'channel' => 'email',
            'provider' => 'smtp',
            'communication_account_id' => $default->id,
            'status' => NotificationDelivery::STATUS_SENT,
        ]);
        $campaign = $this->campaign($user);
        $campaign->channels()->create([
            'channel' => 'email',
            'content' => 'Hello {{customer_name}}',
            'is_enabled' => true,
        ]);

        $resolved = app(MarketingCampaignService::class)->lockSender($campaign);

        $this->assertSame($available->id, $resolved?->id);
        $this->assertSame(
            $available->id,
            data_get($campaign->refresh()->tracking, 'resolved_sender_accounts.email'),
        );
    }

    public function test_campaign_waits_when_the_locked_sender_reaches_its_hourly_limit(): void
    {
        config(['queue.default' => 'database']);
        Queue::fake();
        $user = User::factory()->create();
        $sender = $this->emailSender($user, ['hourly_limit' => 1]);
        $this->emailSender($user, [
            'label' => 'Available fallback sender',
            'is_default_marketing' => true,
        ]);
        $usedNotification = Notification::query()->create(['type' => 'test', 'title' => 'Used capacity']);
        NotificationDelivery::query()->create([
            'notification_id' => $usedNotification->id,
            'channel' => 'email',
            'provider' => 'smtp',
            'communication_account_id' => $sender->id,
            'status' => NotificationDelivery::STATUS_SENT,
        ]);
        $campaign = $this->campaign($user, [
            'status' => 'queued',
            'tracking' => ['resolved_sender_accounts' => ['email' => $sender->id]],
        ]);
        $campaign->channels()->create([
            'channel' => 'email',
            'content' => 'Hello {{customer_name}}',
            'is_enabled' => true,
        ]);
        $campaign->recipients()->create([
            'source_type' => 'customers',
            'source_id' => 900,
            'email' => 'waiting@example.test',
            'status' => 'pending',
        ]);
        $this->enableMarketingQueue();

        (new DispatchMarketingCampaign($campaign->id))->handle(
            app(MarketingCampaignService::class),
            app(MarketingCampaignProgressService::class),
        );

        Queue::assertNotPushed(ProcessMarketingCampaignBatch::class);
        $this->assertSame('scheduled', $campaign->refresh()->status);
        $this->assertTrue($campaign->scheduled_at->isFuture());
        $this->assertSame('pending', $campaign->recipients()->sole()->status);
        $this->assertSame(
            $sender->id,
            data_get($campaign->tracking, 'resolved_sender_accounts.email'),
        );
    }

    public function test_locked_sender_limit_controls_the_campaign_batch_size(): void
    {
        config(['queue.default' => 'database']);
        Queue::fake();
        $user = User::factory()->create();
        $sender = $this->emailSender($user, ['hourly_limit' => 40]);
        $campaign = $this->campaign($user, [
            'status' => 'queued',
            'tracking' => ['resolved_sender_accounts' => ['email' => $sender->id]],
        ]);
        $campaign->channels()->create([
            'channel' => 'email',
            'content' => 'Hello {{customer_name}}',
            'is_enabled' => true,
        ]);
        $campaign->recipients()->createMany(collect(range(1, 90))->map(fn (int $number): array => [
            'source_type' => 'customers',
            'source_id' => $number,
            'email' => "sender-limit{$number}@example.test",
            'status' => 'pending',
        ])->all());
        $this->enableMarketingQueue();

        (new DispatchMarketingCampaign($campaign->id))->handle(
            app(MarketingCampaignService::class),
            app(MarketingCampaignProgressService::class),
        );

        Queue::assertPushed(
            ProcessMarketingCampaignBatch::class,
            fn (ProcessMarketingCampaignBatch $job): bool => count($job->recipientIds) === 40,
        );
        $this->assertSame(40, $campaign->recipients()->where('status', 'batched')->count());
        $this->assertSame(50, $campaign->recipients()->where('status', 'pending')->count());
    }

    public function test_hourly_customer_limit_reschedules_pending_recipients_for_the_next_hour(): void
    {
        $this->travelTo(Carbon::parse('2026-08-31 10:15:00', 'UTC'));
        $user = User::factory()->create();
        $campaign = $this->campaign($user, [
            'status' => 'processing',
            'daily_recipient_limit' => 500,
            'hourly_recipient_limit' => 100,
            'started_at' => now(),
        ]);
        $campaign->recipients()->createMany(collect(range(1, 100))->map(fn (int $number): array => [
            'source_type' => 'customers',
            'source_id' => $number,
            'name' => 'Sent Customer '.$number,
            'status' => 'sent',
            'queued_at' => now(),
            'sent_at' => now(),
        ])->all());
        $campaign->recipients()->create([
            'source_type' => 'customers',
            'source_id' => 101,
            'name' => 'Pending Customer',
            'status' => 'pending',
        ]);
        $progress = app(MarketingCampaignProgressService::class);

        $this->assertSame(0, $progress->remainingCapacity($campaign));

        $progress->refresh($campaign);

        $campaign->refresh();
        $this->assertSame('scheduled', $campaign->status);
        $this->assertSame('2026-08-31T11:15:00+00:00', $campaign->scheduled_at->toIso8601String());
    }

    public function test_custom_campaign_objective_is_valid(): void
    {
        $user = User::factory()->create();
        $audience = MarketingAudience::create([
            'name' => fake()->unique()->words(3, true),
            'filters' => [],
            'estimated_count' => 20,
            'is_active' => true,
            'created_by' => $user->id,
        ]);
        $payload = [
            'name' => 'Custom customer update',
            'objective' => 'custom',
            'audience_id' => $audience->id,
            'sending_schedule' => [
                'operating_days' => [2, 4, 6],
                'sending_hours_enabled' => true,
                'sending_hours_start' => '11:00',
                'sending_hours_end' => '17:00',
            ],
            'channels' => [[
                'channel' => 'email',
                'subject' => 'A custom update',
                'content' => 'Custom campaign content.',
            ]],
        ];

        $validator = Validator::make($payload, (new SaveCampaignRequest)->rules());

        $this->assertFalse($validator->fails(), $validator->errors()->first());
    }

    public function test_marketing_settings_use_the_business_timezone_without_a_duplicate_timezone_field(): void
    {
        $settings = require base_path('Modules/Marketing/Config/settings.php');
        $settings['sending']['sending_hours_enabled'] = false;
        $validator = Validator::make(
            ['settings' => $settings],
            (new UpdateMarketingSettingsRequest)->rules(),
        );

        $this->assertFalse($validator->fails(), $validator->errors()->first());
        $this->assertSame(range(1, 7), $settings['sending']['operating_days']);
        $this->assertArrayNotHasKey(
            'settings.general.timezone',
            (new UpdateMarketingSettingsRequest)->rules(),
        );
    }

    public function test_saved_operating_days_replace_the_default_day_list(): void
    {
        $settings = app(MarketingSettingsService::class)->merge([
            'sending' => [
                'operating_days' => [1, 3, 5],
            ],
        ]);

        $this->assertSame([1, 3, 5], $settings['sending']['operating_days']);
        $this->assertSame(2, $settings['sending']['daily_frequency_limit']);
    }

    public function test_campaigns_wait_for_the_configured_business_sending_window(): void
    {
        SiteSettingService::updateOrCreate('site_settings', [
            'business_timezone' => 'Asia/Dhaka',
        ]);
        SiteSettingService::forgetCache('site_settings');

        $settings = require base_path('Modules/Marketing/Config/settings.php');
        $settings['sending']['sending_hours_enabled'] = true;
        $settings['sending']['operating_days'] = [1, 2, 3, 4, 5];
        $settings['sending']['sending_hours_start'] = '10:00';
        $settings['sending']['sending_hours_end'] = '18:00';
        InstalledPackage::updateOrCreate(['slug' => 'marketing'], [
            'name' => 'Marketing',
            'status' => InstalledPackage::STATUS_ENABLED,
            'settings' => $settings,
        ]);

        $service = app(MarketingSettingsService::class);
        $beforeOpening = Carbon::parse('2026-08-31 09:00:00', 'Asia/Dhaka');
        $duringBusinessHours = Carbon::parse('2026-08-31 14:30:00', 'Asia/Dhaka');
        $afterClosing = Carbon::parse('2026-08-31 18:00:00', 'Asia/Dhaka');
        $weekend = Carbon::parse('2026-09-05 12:00:00', 'Asia/Dhaka');
        $beforeOpeningUtc = Carbon::parse('2026-08-31 02:00:00', 'UTC');

        $this->assertSame(
            '2026-08-31 10:00:00',
            $service->nextAllowedAt($beforeOpening)->format('Y-m-d H:i:s'),
        );
        $this->assertSame(
            '2026-08-31 14:30:00',
            $service->nextAllowedAt($duringBusinessHours)->format('Y-m-d H:i:s'),
        );
        $this->assertSame(
            '2026-09-01 10:00:00',
            $service->nextAllowedAt($afterClosing)->format('Y-m-d H:i:s'),
        );
        $this->assertSame(
            '2026-09-07 10:00:00',
            $service->nextAllowedAt($weekend)->format('Y-m-d H:i:s'),
        );
        $this->assertSame(
            '2026-08-31T04:00:00+00:00',
            $service->nextAllowedAt($beforeOpeningUtc)->toIso8601String(),
        );
    }

    public function test_operating_days_still_apply_when_sending_hours_are_disabled(): void
    {
        SiteSettingService::updateOrCreate('site_settings', [
            'business_timezone' => 'Asia/Dhaka',
        ]);
        SiteSettingService::forgetCache('site_settings');

        $settings = require base_path('Modules/Marketing/Config/settings.php');
        $settings['sending']['operating_days'] = [1, 2, 3, 4, 5];
        $settings['sending']['sending_hours_enabled'] = false;
        InstalledPackage::updateOrCreate(['slug' => 'marketing'], [
            'name' => 'Marketing',
            'status' => InstalledPackage::STATUS_ENABLED,
            'settings' => $settings,
        ]);

        $service = app(MarketingSettingsService::class);
        $weekend = Carbon::parse('2026-09-05 12:00:00', 'Asia/Dhaka');
        $weekday = Carbon::parse('2026-09-07 02:30:00', 'Asia/Dhaka');

        $this->assertSame(
            '2026-09-07 00:00:00',
            $service->nextAllowedAt($weekend)->format('Y-m-d H:i:s'),
        );
        $this->assertSame(
            '2026-09-07 02:30:00',
            $service->nextAllowedAt($weekday)->format('Y-m-d H:i:s'),
        );
    }

    public function test_campaign_custom_schedule_overrides_the_global_schedule_when_launched(): void
    {
        $this->travelTo(Carbon::parse('2026-09-05 12:00:00', 'Asia/Dhaka')->utc());
        SiteSettingService::updateOrCreate('site_settings', [
            'business_timezone' => 'Asia/Dhaka',
        ]);
        SiteSettingService::forgetCache('site_settings');

        $settings = require base_path('Modules/Marketing/Config/settings.php');
        $settings['sending']['operating_days'] = [1, 2, 3, 4, 5];
        $settings['sending']['sending_hours_enabled'] = true;
        $settings['sending']['sending_hours_start'] = '10:00';
        $settings['sending']['sending_hours_end'] = '18:00';
        InstalledPackage::updateOrCreate(['slug' => 'marketing'], [
            'name' => 'Marketing',
            'status' => InstalledPackage::STATUS_ENABLED,
            'settings' => $settings,
        ]);
        config(['queue.default' => 'database']);
        Queue::fake();
        $this->enableMarketingQueue();

        $user = User::factory()->create();
        CommunicationAccount::query()->create([
            'label' => 'Weekend marketing email',
            'channel' => 'email',
            'provider' => 'smtp',
            'is_active' => true,
            'health_status' => 'healthy',
            'created_by' => $user->id,
            'updated_by' => $user->id,
        ]);
        $campaign = $this->campaign($user, [
            'sending_schedule' => [
                'operating_days' => [6],
                'sending_hours_enabled' => true,
                'sending_hours_start' => '10:00',
                'sending_hours_end' => '18:00',
            ],
        ]);
        $campaign->channels()->create([
            'channel' => 'email',
            'subject' => 'Saturday campaign',
            'content' => 'Hello {{customer_name}}',
            'is_enabled' => true,
        ]);

        $launched = app(MarketingCampaignService::class)->launch($campaign, $user->id);

        $this->assertSame('queued', $launched->status);
        Queue::assertPushed(
            DispatchMarketingCampaign::class,
            fn (DispatchMarketingCampaign $job): bool => $job->campaignId === $campaign->id,
        );
    }

    public function test_pending_batches_resume_in_the_campaign_custom_schedule(): void
    {
        $this->travelTo(Carbon::parse('2026-09-05 18:05:00', 'Asia/Dhaka')->utc());
        SiteSettingService::updateOrCreate('site_settings', [
            'business_timezone' => 'Asia/Dhaka',
        ]);
        SiteSettingService::forgetCache('site_settings');

        $user = User::factory()->create();
        $campaign = $this->campaign($user, [
            'status' => 'processing',
            'started_at' => now()->subHour(),
            'sending_schedule' => [
                'operating_days' => [6],
                'sending_hours_enabled' => true,
                'sending_hours_start' => '10:00',
                'sending_hours_end' => '18:00',
            ],
        ]);
        $campaign->recipients()->create([
            'source_type' => 'customers',
            'source_id' => 808,
            'name' => 'Pending weekend customer',
            'status' => 'pending',
        ]);

        app(MarketingCampaignProgressService::class)->refresh($campaign);

        $campaign->refresh();
        $this->assertSame('scheduled', $campaign->status);
        $this->assertSame('2026-09-12T04:00:00+00:00', $campaign->scheduled_at->toIso8601String());
    }

    public function test_start_time_operating_window_and_sending_limits_work_together(): void
    {
        SiteSettingService::updateOrCreate('site_settings', [
            'business_timezone' => 'Asia/Dhaka',
        ]);
        SiteSettingService::forgetCache('site_settings');
        $this->travelTo(Carbon::parse('2026-08-31 08:00:00', 'Asia/Dhaka')->utc());
        config(['queue.default' => 'database']);
        Queue::fake();
        $this->enableMarketingQueue();

        $user = User::factory()->create();
        CommunicationAccount::query()->create([
            'label' => 'Scheduled campaign email',
            'channel' => 'email',
            'provider' => 'smtp',
            'is_active' => true,
            'health_status' => 'healthy',
            'created_by' => $user->id,
            'updated_by' => $user->id,
        ]);
        $campaign = $this->campaign($user, [
            'scheduled_at' => Carbon::parse('2026-08-31 09:00:00', 'Asia/Dhaka')->utc(),
            'daily_recipient_limit' => 20,
            'hourly_recipient_limit' => 5,
            'sending_schedule' => [
                'operating_days' => [1],
                'sending_hours_enabled' => true,
                'sending_hours_start' => '10:00',
                'sending_hours_end' => '19:00',
            ],
        ]);
        $campaign->channels()->create([
            'channel' => 'email',
            'subject' => 'Monday update',
            'content' => 'Hello {{customer_name}}',
            'is_enabled' => true,
        ]);
        $campaign->recipients()->createMany(collect(range(1, 12))->map(fn (int $number): array => [
            'source_type' => 'customers',
            'source_id' => $number,
            'name' => 'Scheduled Customer '.$number,
            'email' => "scheduled{$number}@example.test",
            'status' => 'pending',
        ])->all());

        $launched = app(MarketingCampaignService::class)->launch($campaign, $user->id);

        $this->assertSame('scheduled', $launched->status);
        $this->assertSame('2026-08-31T04:00:00+00:00', $launched->scheduled_at->toIso8601String());

        $this->travelTo(Carbon::parse('2026-08-31 10:00:00', 'Asia/Dhaka')->utc());
        (new DispatchDueCampaigns)->handle();
        (new DispatchMarketingCampaign($campaign->id))->handle(
            app(MarketingCampaignService::class),
            app(MarketingCampaignProgressService::class),
        );

        Queue::assertPushed(
            ProcessMarketingCampaignBatch::class,
            fn (ProcessMarketingCampaignBatch $job): bool => count($job->recipientIds) === 5,
        );
        $this->assertSame(5, $campaign->recipients()->where('status', 'batched')->count());
        $this->assertSame(7, $campaign->recipients()->where('status', 'pending')->count());
    }

    public function test_email_campaign_content_is_sanitized_when_the_draft_is_saved(): void
    {
        $user = User::factory()->create();
        $audience = MarketingAudience::create([
            'name' => 'Email customers',
            'filters' => [],
            'estimated_count' => 20,
            'is_active' => true,
            'created_by' => $user->id,
        ]);

        $campaign = app(MarketingCampaignService::class)->save([
            'name' => 'Safe email campaign',
            'objective' => 'announcement',
            'audience_id' => $audience->id,
            'daily_recipient_limit' => 200,
            'hourly_recipient_limit' => 50,
            'sending_schedule' => [
                'operating_days' => [1, 3, 5],
                'sending_hours_enabled' => false,
                'sending_hours_start' => '09:00',
                'sending_hours_end' => '21:00',
            ],
            'channels' => [[
                'channel' => 'email',
                'subject' => 'Customer update',
                'content' => '<p>Hello <strong>{{customer_name}}</strong></p><script>alert(1)</script>',
                'configuration' => [
                    'track_clicks' => true,
                    'unsubscribe_enabled' => true,
                ],
            ]],
        ], null, $user->id);

        $channel = $campaign->channels->first();
        $content = $channel->content;

        $this->assertSame(200, $campaign->daily_recipient_limit);
        $this->assertSame(50, $campaign->hourly_recipient_limit);
        $this->assertSame([1, 3, 5], $campaign->sending_schedule['operating_days']);
        $this->assertFalse($campaign->sending_schedule['sending_hours_enabled']);
        $this->assertTrue($channel->configuration['unsubscribe_enabled']);
        $this->assertStringContainsString('<strong>{{customer_name}}</strong>', $content);
        $this->assertStringNotContainsStringIgnoringCase('<script', $content);
    }

    public function test_global_email_unsubscribe_setting_is_only_a_new_campaign_default(): void
    {
        $settings = require base_path('Modules/Marketing/Config/settings.php');
        $settings['email']['unsubscribe_enabled'] = true;
        InstalledPackage::updateOrCreate(['slug' => 'marketing'], [
            'name' => 'Marketing',
            'status' => InstalledPackage::STATUS_ENABLED,
            'settings' => $settings,
        ]);

        $meta = app(MarketingCampaignService::class)->meta();

        $this->assertTrue(data_get($meta, 'campaign_defaults.email.unsubscribe_enabled'));
        $this->assertSame(
            $settings['email']['unsubscribe_message'],
            data_get($meta, 'campaign_defaults.email.unsubscribe_message'),
        );
        $this->assertSame(
            $settings['email']['unsubscribe_link_label'],
            data_get($meta, 'campaign_defaults.email.unsubscribe_link_label'),
        );
    }

    public function test_global_tracking_settings_are_only_new_campaign_defaults(): void
    {
        $settings = require base_path('Modules/Marketing/Config/settings.php');
        $settings['tracking']['email_opens_enabled'] = false;
        $settings['tracking']['link_clicks_enabled'] = false;
        InstalledPackage::updateOrCreate(['slug' => 'marketing'], [
            'name' => 'Marketing',
            'status' => InstalledPackage::STATUS_ENABLED,
            'settings' => $settings,
        ]);

        $defaults = app(MarketingCampaignService::class)->meta()['campaign_defaults'];

        $this->assertFalse(data_get($defaults, 'tracking.email_opens_enabled'));
        $this->assertFalse(data_get($defaults, 'tracking.link_clicks_enabled'));
    }

    public function test_campaign_resource_returns_the_saved_schedule_for_editing(): void
    {
        $user = User::factory()->create();
        $campaign = $this->campaign($user, [
            'daily_recipient_limit' => 300,
            'hourly_recipient_limit' => 40,
            'sending_schedule' => [
                'operating_days' => [1, 3, 5],
                'sending_hours_enabled' => true,
                'sending_hours_start' => '10:00',
                'sending_hours_end' => '19:00',
            ],
        ]);

        $resource = (new MarketingCampaignResource($campaign))->resolve();

        $this->assertSame(300, $resource['daily_recipient_limit']);
        $this->assertSame(40, $resource['hourly_recipient_limit']);
        $this->assertSame($campaign->sending_schedule, $resource['sending_schedule']);
    }

    public function test_email_unsubscribe_setting_adds_the_footer_and_persists_suppression(): void
    {
        if (! Route::has('marketing.unsubscribe.show')) {
            Route::get('/marketing/unsubscribe/{token}', fn (string $token) => $token)
                ->name('marketing.unsubscribe.show');
        }
        Route::getRoutes()->refreshNameLookups();

        $settings = require base_path('Modules/Marketing/Config/settings.php');
        $settings['email']['unsubscribe_enabled'] = true;
        InstalledPackage::updateOrCreate(['slug' => 'marketing'], [
            'name' => 'Marketing',
            'status' => InstalledPackage::STATUS_ENABLED,
            'settings' => $settings,
        ]);
        $user = User::factory()->create();
        $campaign = $this->campaign($user);
        $recipient = $campaign->recipients()->create([
            'source_type' => 'customers',
            'source_id' => 501,
            'name' => 'Unsubscribe Customer',
            'email' => 'Customer@Example.test',
            'status' => 'pending',
        ]);
        $service = app(MarketingUnsubscribeService::class);

        $prepared = $service->prepareEmail('<p>Campaign message</p>', $recipient);

        $this->assertStringContainsString('Unsubscribe', $prepared['html']);
        $this->assertSame(
            route('marketing.unsubscribe.show', ['token' => $recipient->tracking_token]),
            $prepared['url'],
        );

        $service->unsubscribe($recipient);
        $service->unsubscribe($recipient);

        $this->assertTrue($service->isSuppressed('email', 'customer@example.test'));
        $this->assertDatabaseCount('marketing_suppressions', 1);
        $this->assertDatabaseHas('marketing_suppressions', [
            'channel' => 'email',
            'contact' => 'customer@example.test',
            'reason' => 'unsubscribed',
        ]);
        $this->assertSame(1, $campaign->events()->where('event_type', 'unsubscribed')->count());
    }

    public function test_existing_email_suppression_is_enforced_when_the_footer_option_is_off(): void
    {
        $user = User::factory()->create();
        $campaign = $this->campaign($user, ['status' => 'processing']);
        $campaign->channels()->create([
            'channel' => 'email',
            'subject' => 'Suppression check',
            'content' => '<p>Hello {{customer_name}}</p>',
            'is_enabled' => true,
        ]);
        $recipient = $campaign->recipients()->create([
            'source_type' => 'customers',
            'source_id' => 502,
            'name' => 'Suppressed Customer',
            'email' => 'suppressed@example.test',
            'status' => 'batched',
            'queued_at' => now(),
        ]);
        $unsubscribes = app(MarketingUnsubscribeService::class);
        $unsubscribes->unsubscribe($recipient);

        (new ProcessMarketingCampaignBatch($campaign->id, [$recipient->id]))->handle(
            app(MarketingSettingsService::class),
            app(MarketingMessageContentService::class),
            app(NotificationService::class),
            app(MarketingCampaignProgressService::class),
            app(MarketingEmailTrackingService::class),
            $unsubscribes,
        );

        $recipient->refresh();
        $this->assertSame('skipped', $recipient->status);
        $this->assertSame('Recipient unsubscribed from marketing emails.', $recipient->error_message);
        $this->assertSame('completed', $campaign->refresh()->status);
    }

    public function test_campaign_saved_unsubscribe_choice_controls_the_sent_email(): void
    {
        if (! Route::has('marketing.unsubscribe.show')) {
            Route::get('/marketing/unsubscribe/{token}', fn (string $token) => $token)
                ->name('marketing.unsubscribe.show');
        }
        if (! Route::has('marketing.email.open')) {
            Route::get('/marketing/email/open/{token}.gif', fn (string $token) => $token)
                ->name('marketing.email.open');
        }
        Route::getRoutes()->refreshNameLookups();

        $user = User::factory()->create();
        $sender = $this->emailSender($user);
        $campaign = $this->campaign($user, [
            'status' => 'processing',
            'tracking' => ['resolved_sender_accounts' => ['email' => $sender->id]],
        ]);
        $campaign->channels()->create([
            'channel' => 'email',
            'subject' => 'Campaign preference',
            'content' => '<p>Hello {{customer_name}}</p>',
            'configuration' => [
                'track_clicks' => false,
                'unsubscribe_enabled' => true,
                'unsubscribe_message' => 'You received this travel update from our team.',
                'unsubscribe_link_label' => 'Stop these emails',
            ],
            'is_enabled' => true,
        ]);
        $recipient = $campaign->recipients()->create([
            'source_type' => 'customers',
            'source_id' => 503,
            'name' => 'Saved Preference Customer',
            'email' => 'saved-preference@example.test',
            'status' => 'batched',
            'queued_at' => now(),
        ]);

        (new ProcessMarketingCampaignBatch($campaign->id, [$recipient->id]))->handle(
            app(MarketingSettingsService::class),
            app(MarketingMessageContentService::class),
            app(NotificationService::class),
            app(MarketingCampaignProgressService::class),
            app(MarketingEmailTrackingService::class),
            app(MarketingUnsubscribeService::class),
        );

        $notification = Notification::query()->where('type', 'marketing_campaign')->sole();
        $delivery = $notification->deliveries()->sole();

        $this->assertSame($sender->id, $delivery->communication_account_id);
        $this->assertTrue((bool) $delivery->payload['sender_account_locked']);
        $this->assertStringContainsString(
            'You received this travel update from our team.',
            $delivery->payload['email_html'],
        );
        $this->assertStringContainsString('Stop these emails', $delivery->payload['email_html']);
        $this->assertSame(
            route('marketing.unsubscribe.show', ['token' => $recipient->tracking_token]),
            $delivery->payload['email_list_unsubscribe_url'],
        );
        $this->assertArrayNotHasKey('email_html', $notification->data);
    }

    public function test_public_unsubscribe_page_confirms_and_saves_the_request(): void
    {
        View::addNamespace('marketing', base_path('Modules/Marketing/Resources/views'));
        Route::get('/marketing/unsubscribe/{token}', [MarketingUnsubscribeController::class, 'show'])
            ->name('marketing.unsubscribe.show');
        Route::post('/marketing/unsubscribe/{token}', [MarketingUnsubscribeController::class, 'store'])
            ->name('marketing.unsubscribe.store');
        Route::getRoutes()->refreshNameLookups();

        $user = User::factory()->create();
        $campaign = $this->campaign($user);
        $recipient = $campaign->recipients()->create([
            'source_type' => 'customers',
            'source_id' => 503,
            'name' => 'Public Unsubscribe Customer',
            'email' => 'public-unsubscribe@example.test',
            'status' => 'sent',
            'sent_at' => now(),
        ]);
        $controller = app(MarketingUnsubscribeController::class);
        $confirmationPage = $controller->show($recipient->tracking_token)->render();

        $this->assertStringContainsString('Stop marketing emails?', $confirmationPage);
        $this->assertStringNotContainsString('public-unsubscribe@example.test', $confirmationPage);

        $completedPage = $controller->store($recipient->tracking_token)->render();

        $this->assertStringContainsString('You are unsubscribed', $completedPage);

        $this->assertTrue(
            app(MarketingUnsubscribeService::class)
                ->isSuppressed('email', 'public-unsubscribe@example.test'),
        );
    }

    public function test_per_campaign_schedule_and_limits_persist_across_create_and_edit(): void
    {
        SiteSettingService::updateOrCreate('site_settings', [
            'business_timezone' => 'Asia/Dhaka',
        ]);
        SiteSettingService::forgetCache('site_settings');
        $user = User::factory()->create();
        $audience = MarketingAudience::create([
            'name' => 'Editable campaign audience',
            'filters' => [],
            'estimated_count' => 50,
            'is_active' => true,
            'created_by' => $user->id,
        ]);
        $service = app(MarketingCampaignService::class);
        $createdAt = now('Asia/Dhaka')->addDays(2)->setTime(11, 30);
        $editedAt = now('Asia/Dhaka')->addDays(3)->setTime(16, 45);

        $campaign = $service->save([
            'name' => 'Editable schedule',
            'objective' => 'announcement',
            'audience_id' => $audience->id,
            'scheduled_at' => $createdAt->format('Y-m-d\TH:i'),
            'scheduled_timezone' => 'Asia/Dhaka',
            'daily_recipient_limit' => 200,
            'hourly_recipient_limit' => 25,
            'sending_schedule' => [
                'operating_days' => [1, 3, 5],
                'sending_hours_enabled' => true,
                'sending_hours_start' => '10:00',
                'sending_hours_end' => '18:00',
            ],
            'channels' => [[
                'channel' => 'email',
                'subject' => 'Initial subject',
                'content' => '<p>Initial message</p>',
            ]],
        ], null, $user->id);

        $this->assertSame([1, 3, 5], $campaign->sending_schedule['operating_days']);
        $this->assertSame(200, $campaign->daily_recipient_limit);
        $this->assertSame(25, $campaign->hourly_recipient_limit);
        $this->assertSame($createdAt->utc()->toIso8601String(), $campaign->scheduled_at->toIso8601String());

        $updated = $service->save([
            'name' => 'Edited schedule',
            'objective' => 'reminder',
            'audience_id' => $audience->id,
            'scheduled_at' => $editedAt->format('Y-m-d\TH:i'),
            'scheduled_timezone' => 'Asia/Dhaka',
            'daily_recipient_limit' => 80,
            'hourly_recipient_limit' => 10,
            'sending_schedule' => [
                'operating_days' => [2, 4, 6],
                'sending_hours_enabled' => false,
                'sending_hours_start' => '08:30',
                'sending_hours_end' => '20:30',
            ],
            'channels' => [[
                'channel' => 'email',
                'subject' => 'Updated subject',
                'content' => '<p>Updated message</p>',
            ]],
        ], $campaign, $user->id)->refresh()->load(['audience', 'channels']);
        $resource = (new MarketingCampaignResource($updated))->resolve();

        $this->assertSame('Edited schedule', $updated->name);
        $this->assertSame([2, 4, 6], $updated->sending_schedule['operating_days']);
        $this->assertFalse($updated->sending_schedule['sending_hours_enabled']);
        $this->assertSame('08:30', $updated->sending_schedule['sending_hours_start']);
        $this->assertSame('20:30', $updated->sending_schedule['sending_hours_end']);
        $this->assertSame(80, $updated->daily_recipient_limit);
        $this->assertSame(10, $updated->hourly_recipient_limit);
        $this->assertSame($editedAt->utc()->toIso8601String(), $updated->scheduled_at->toIso8601String());
        $this->assertSame('Updated subject', $updated->channels->sole()->subject);
        $this->assertSame($updated->sending_schedule, $resource['sending_schedule']);
        $this->assertSame(80, $resource['daily_recipient_limit']);
        $this->assertSame(10, $resource['hourly_recipient_limit']);
    }

    public function test_email_open_and_click_tracking_are_unique_per_campaign_recipient(): void
    {
        Route::middleware('web')->group(function (): void {
            if (! Route::has('marketing.email.open')) {
                Route::get('/marketing/email/open/{token}.gif', [MarketingEmailTrackingController::class, 'open'])
                    ->name('marketing.email.open');
            }

            if (! Route::has('short-links.redirect')) {
                Route::get('/t/{token}', fn (string $token) => $token)
                    ->name('short-links.redirect');
            }
        });
        Route::getRoutes()->refreshNameLookups();
        Event::listen(ShortLinkClicked::class, RecordMarketingShortLinkClick::class);

        $user = User::factory()->create();
        $campaign = $this->campaign($user, ['status' => 'completed', 'sent_count' => 1]);
        $campaign->channels()->create([
            'channel' => 'email',
            'subject' => 'Tracked offer',
            'content' => '<p>Offer</p><a href="https://example.test/offers/summer">View offer</a>',
            'configuration' => ['track_opens' => true, 'track_clicks' => true],
            'is_enabled' => true,
        ]);
        $recipient = $campaign->recipients()->create([
            'source_type' => 'customers',
            'source_id' => 101,
            'name' => 'Tracked Customer',
            'email' => 'tracked@example.test',
            'status' => 'sent',
            'sent_at' => now(),
        ]);
        $html = app(MarketingEmailTrackingService::class)->prepare(
            '<p>Hello</p><a href="https://example.test/offers/summer">View offer</a>',
            $recipient,
        );

        $this->assertStringContainsString(route('marketing.email.open', $recipient->tracking_token), $html);
        $this->assertStringContainsString('/t/', $html);
        preg_match('/href="([^"]+)"/', $html, $link);
        $clickUrl = html_entity_decode($link[1], ENT_QUOTES | ENT_HTML5, 'UTF-8');

        $controller = app(MarketingEmailTrackingController::class);
        $this->assertSame(200, $controller->open($recipient->tracking_token)->getStatusCode());
        $this->assertSame(200, $controller->open($recipient->tracking_token)->getStatusCode());
        $shortLink = ShortLink::query()->where('linkable_id', $recipient->id)->sole();
        $this->assertSame(route('short-links.redirect', $shortLink->token), $clickUrl);
        $this->assertSame('https://example.test/offers/summer', app(ShortLinkService::class)->follow($shortLink->token));
        app(ShortLinkService::class)->follow($shortLink->token);

        $this->assertSame(1, $campaign->events()->where('event_type', 'opened')->count());
        $this->assertSame(1, $campaign->events()->where('event_type', 'clicked')->count());

        $summary = app(MarketingReportService::class)->reports()['summary'];
        $this->assertSame(1, $summary['sent']);
        $this->assertSame(1, $summary['opened']);
        $this->assertSame(100.0, $summary['open_rate']);
        $this->assertSame(1, $summary['clicked']);
        $this->assertSame(100.0, $summary['click_rate']);
    }

    public function test_campaign_reports_filter_metrics_statuses_and_issues_per_campaign(): void
    {
        $user = User::factory()->create();
        $campaign = $this->campaign($user, [
            'status' => 'completed',
            'recipient_count' => 2,
            'sent_count' => 1,
            'failed_count' => 1,
        ]);
        $campaign->channels()->create([
            'channel' => 'email',
            'subject' => 'Report campaign',
            'content' => '<a href="https://example.test/offer">View offer</a>',
            'configuration' => ['track_opens' => true, 'track_clicks' => true],
            'is_enabled' => true,
        ]);
        $sent = $campaign->recipients()->create([
            'source_type' => 'customers',
            'source_id' => 601,
            'name' => 'Sent Customer',
            'email' => 'sent-report@example.test',
            'status' => 'sent',
            'sent_at' => now(),
        ]);
        $campaign->recipients()->create([
            'source_type' => 'customers',
            'source_id' => 602,
            'name' => 'Failed Customer',
            'email' => 'failed-report@example.test',
            'status' => 'failed',
            'failed_at' => now(),
            'error_message' => 'Mailbox rejected the message.',
        ]);
        $campaign->events()->createMany([
            [
                'marketing_recipient_id' => $sent->id,
                'event_type' => 'opened',
                'occurred_at' => now(),
            ],
            [
                'marketing_recipient_id' => $sent->id,
                'event_type' => 'clicked',
                'occurred_at' => now(),
            ],
        ]);

        $other = $this->campaign($user, [
            'status' => 'completed',
            'recipient_count' => 5,
            'sent_count' => 5,
        ]);
        $other->channels()->create([
            'channel' => 'sms',
            'content' => 'Another campaign',
            'is_enabled' => true,
        ]);

        $report = app(MarketingReportService::class)->reports([
            'campaign_id' => $campaign->id,
        ]);

        $this->assertSame(1, $report['summary']['campaigns']);
        $this->assertSame(2, $report['summary']['recipients']);
        $this->assertSame(1, $report['summary']['sent']);
        $this->assertSame(1, $report['summary']['failed']);
        $this->assertSame(1, $report['summary']['opened']);
        $this->assertSame(1, $report['summary']['clicked']);
        $this->assertSame($campaign->id, $report['selected_campaign']['id']);
        $this->assertSame(1, $report['recipient_statuses']['sent']);
        $this->assertSame(1, $report['recipient_statuses']['failed']);
        $this->assertSame('Mailbox rejected the message.', $report['recent_issues'][0]['reason']);
        $this->assertArrayNotHasKey('campaigns', $report);

        $smsReport = app(MarketingReportService::class)->reports(['channel' => 'sms']);
        $this->assertSame(1, $smsReport['summary']['campaigns']);
        $this->assertSame(5, $smsReport['summary']['sent']);
        $this->assertNull($smsReport['selected_campaign']);
    }

    public function test_click_tracking_can_be_disabled_without_changing_original_email_links(): void
    {
        if (! Route::has('marketing.email.open')) {
            Route::get('/marketing/email/open/{token}.gif', [MarketingEmailTrackingController::class, 'open'])
                ->name('marketing.email.open');
            Route::getRoutes()->refreshNameLookups();
        }

        $user = User::factory()->create();
        $campaign = $this->campaign($user);
        $recipient = $campaign->recipients()->create([
            'source_type' => 'customers',
            'source_id' => 202,
            'email' => 'original@example.test',
            'status' => 'sent',
        ]);
        $html = app(MarketingEmailTrackingService::class)->prepare(
            '<a href="https://facebook.com/example">Facebook</a>',
            $recipient,
            false,
        );

        $this->assertStringContainsString('href="https://facebook.com/example"', $html);
        $this->assertStringContainsString('/marketing/email/open/', $html);
        $this->assertSame(0, ShortLink::query()->count());
    }

    public function test_email_open_tracking_can_be_disabled_while_link_tracking_remains_enabled(): void
    {
        if (! Route::has('marketing.email.open')) {
            Route::get('/marketing/email/open/{token}.gif', [MarketingEmailTrackingController::class, 'open'])
                ->name('marketing.email.open');
        }
        if (! Route::has('short-links.redirect')) {
            Route::get('/t/{token}', fn (string $token) => $token)
                ->name('short-links.redirect');
        }
        Route::getRoutes()->refreshNameLookups();

        $user = User::factory()->create();
        $campaign = $this->campaign($user);
        $recipient = $campaign->recipients()->create([
            'source_type' => 'customers',
            'source_id' => 203,
            'email' => 'click-only@example.test',
            'status' => 'sent',
        ]);

        $html = app(MarketingEmailTrackingService::class)->prepare(
            '<a href="https://example.test/offer">Offer</a>',
            $recipient,
            trackClicks: true,
            trackOpens: false,
        );

        $this->assertStringContainsString('/t/', $html);
        $this->assertStringNotContainsString('/marketing/email/open/', $html);
    }

    public function test_plain_email_urls_are_linked_and_tracked_without_changing_visible_text(): void
    {
        if (! Route::has('marketing.email.open')) {
            Route::get('/marketing/email/open/{token}.gif', [MarketingEmailTrackingController::class, 'open'])
                ->name('marketing.email.open');
        }
        if (! Route::has('short-links.redirect')) {
            Route::get('/t/{token}', fn (string $token) => $token)
                ->name('short-links.redirect');
        }
        Route::getRoutes()->refreshNameLookups();

        $user = User::factory()->create();
        $campaign = $this->campaign($user);
        $recipient = $campaign->recipients()->create([
            'source_type' => 'customers',
            'source_id' => 303,
            'email' => 'plain-link@example.test',
            'status' => 'sent',
        ]);
        $destination = 'https://www.facebook.com/profile.php?id=61588792813765';

        $html = app(MarketingEmailTrackingService::class)->prepare(
            '<p>Explore our offer: '.$destination.'</p>',
            $recipient,
        );

        $this->assertStringContainsString('href="'.route('short-links.redirect', ShortLink::query()->sole()->token).'"', $html);
        $this->assertStringContainsString('>'.$destination.'</a>', $html);
        $this->assertSame($destination, ShortLink::query()->sole()->destination_url);
    }

    public function test_public_email_tracking_controllers_record_opens_and_redirect_link_clicks(): void
    {
        Route::get('/marketing/email/open/{token}.gif', [MarketingEmailTrackingController::class, 'open'])
            ->whereUuid('token')
            ->name('marketing.email.open');
        Route::get('/t/{token}', PublicShortLinkController::class)
            ->where('token', '[A-Za-z0-9]{10,16}')
            ->name('short-links.redirect');
        Route::getRoutes()->refreshNameLookups();
        Event::listen(ShortLinkClicked::class, RecordMarketingShortLinkClick::class);

        $user = User::factory()->create();
        $campaign = $this->campaign($user, ['status' => 'completed', 'sent_count' => 1]);
        $recipient = $campaign->recipients()->create([
            'source_type' => 'customers',
            'source_id' => 404,
            'email' => 'public-tracking@example.test',
            'status' => 'sent',
            'sent_at' => now(),
        ]);
        $destination = 'https://example.test/offers/tracked';
        $html = app(MarketingEmailTrackingService::class)->prepare(
            '<a href="'.$destination.'">View tracked offer</a>',
            $recipient,
        );
        preg_match('/href="([^"]+)"/', $html, $link);
        $clickUrl = html_entity_decode($link[1], ENT_QUOTES | ENT_HTML5, 'UTF-8');
        $pixelUrl = route('marketing.email.open', ['token' => $recipient->tracking_token]);

        $trackingController = app(MarketingEmailTrackingController::class);
        $pixelResponse = $trackingController->open($recipient->tracking_token);
        $trackingController->open($recipient->tracking_token);
        $shortLink = ShortLink::query()->sole();
        $shortLinkController = app(PublicShortLinkController::class);
        $redirectResponse = $shortLinkController($shortLink->token, app(ShortLinkService::class));
        $shortLinkController($shortLink->token, app(ShortLinkService::class));

        $this->assertSame($pixelUrl, route('marketing.email.open', ['token' => $recipient->tracking_token]));
        $this->assertSame($clickUrl, route('short-links.redirect', ['token' => $shortLink->token]));
        $this->assertSame(200, $pixelResponse->getStatusCode());
        $this->assertSame('image/gif', $pixelResponse->headers->get('Content-Type'));
        $this->assertStringContainsString('no-store', (string) $pixelResponse->headers->get('Cache-Control'));
        $this->assertStringContainsString('no-cache', (string) $pixelResponse->headers->get('Cache-Control'));
        $this->assertSame($destination, $redirectResponse->getTargetUrl());

        $this->assertSame(1, $campaign->events()->where('event_type', 'opened')->count());
        $this->assertSame(1, $campaign->events()->where('event_type', 'clicked')->count());
        $this->assertSame(2, $shortLink->refresh()->click_count);
    }

    public function test_campaign_schedule_is_stored_as_utc_from_the_business_timezone(): void
    {
        SiteSettingService::updateOrCreate('site_settings', [
            'business_timezone' => 'Asia/Dhaka',
        ]);
        SiteSettingService::forgetCache('site_settings');
        $user = User::factory()->create();
        $this->actingAs($user);
        $localSchedule = now('Asia/Dhaka')->addDay()->setTime(15, 0);
        $audience = MarketingAudience::create([
            'name' => 'Dhaka customers',
            'filters' => [],
            'estimated_count' => 20,
            'is_active' => true,
            'created_by' => $user->id,
        ]);
        $campaign = app(MarketingCampaignService::class)->save([
            'name' => 'Dhaka afternoon campaign',
            'objective' => 'announcement',
            'audience_id' => $audience->id,
            'scheduled_at' => $localSchedule->format('Y-m-d\TH:i'),
            'sending_schedule' => [
                'operating_days' => range(1, 7),
                'sending_hours_enabled' => true,
                'sending_hours_start' => '09:00',
                'sending_hours_end' => '21:00',
            ],
            'channels' => [[
                'channel' => 'email',
                'subject' => 'Update',
                'content' => 'Hello {{customer_name}}',
            ]],
        ], null, $user->id);

        $this->assertSame($localSchedule->utc()->toIso8601String(), $campaign->scheduled_at->toIso8601String());
    }

    public function test_campaign_cannot_be_saved_with_a_past_schedule(): void
    {
        $user = User::factory()->create(['timezone' => 'UTC']);
        $this->actingAs($user);
        $audience = MarketingAudience::create([
            'name' => 'Scheduled customers',
            'filters' => [],
            'estimated_count' => 20,
            'is_active' => true,
            'created_by' => $user->id,
        ]);

        $this->expectException(ValidationException::class);

        app(MarketingCampaignService::class)->save([
            'name' => 'Expired schedule',
            'objective' => 'announcement',
            'audience_id' => $audience->id,
            'scheduled_at' => now()->subHour()->format('Y-m-d\TH:i'),
            'channels' => [[
                'channel' => 'email',
                'subject' => 'Update',
                'content' => '<p>Hello {{customer_name}}</p>',
            ]],
        ], null, $user->id);
    }

    public function test_explicit_submitted_timezone_is_used_for_a_campaign_schedule(): void
    {
        $user = User::factory()->create(['timezone' => null]);
        $this->actingAs($user);
        $localSchedule = now('Asia/Dhaka')->addDay()->setTime(22, 0);
        $audience = MarketingAudience::create([
            'name' => 'Browser timezone customers',
            'filters' => [],
            'estimated_count' => 20,
            'is_active' => true,
            'created_by' => $user->id,
        ]);

        $campaign = app(MarketingCampaignService::class)->save([
            'name' => 'Browser timezone schedule',
            'objective' => 'announcement',
            'audience_id' => $audience->id,
            'scheduled_at' => $localSchedule->format('Y-m-d\TH:i'),
            'scheduled_timezone' => 'Asia/Dhaka',
            'sending_schedule' => [
                'operating_days' => range(1, 7),
                'sending_hours_enabled' => true,
                'sending_hours_start' => '09:00',
                'sending_hours_end' => '21:00',
            ],
            'channels' => [[
                'channel' => 'email',
                'subject' => 'Update',
                'content' => '<p>Hello {{customer_name}}</p>',
            ]],
        ], null, $user->id);

        $this->assertSame($localSchedule->utc()->toIso8601String(), $campaign->scheduled_at->toIso8601String());
    }

    public function test_crm_audience_uses_standalone_lead_contacts_and_excludes_converted_leads(): void
    {
        $audiences = app(MarketingAudienceService::class);
        $this->assertSame(['customers', 'newsletter'], collect($audiences->sources())->pluck('key')->all());

        if (! Schema::hasTable('crm_leads')) {
            Schema::create('crm_leads', function (Blueprint $table): void {
                $table->id();
                $table->foreignId('customer_id')->nullable();
                $table->string('name');
                $table->string('email')->nullable();
                $table->string('phone')->nullable();
                $table->string('whatsapp_number')->nullable();
                $table->string('country')->nullable();
                $table->string('state')->nullable();
                $table->string('city')->nullable();
                $table->json('tags')->nullable();
                $table->string('status')->nullable();
                $table->string('source')->nullable();
                $table->string('priority')->nullable();
                $table->string('interested_module')->nullable();
                $table->unsignedTinyInteger('lead_score')->default(0);
                $table->timestamps();
                $table->softDeletes();
            });
        }
        InstalledPackage::create([
            'slug' => 'crm',
            'name' => 'CRM',
            'status' => InstalledPackage::STATUS_ENABLED,
        ]);
        $matched = Customer::create([
            'customer_code' => 'CUS-CRM-1',
            'name' => 'CRM Customer',
            'email' => 'crm@example.test',
            'status' => 'active',
        ]);
        Customer::create([
            'customer_code' => 'CUS-GENERAL-1',
            'name' => 'General Customer',
            'email' => 'general@example.test',
            'status' => 'active',
        ]);
        DB::table('crm_leads')->insert([
            'customer_id' => $matched->id,
            'name' => 'Converted CRM Lead',
            'email' => 'converted-lead@example.test',
            'status' => 'qualified',
            'source' => 'website',
            'priority' => 'high',
            'lead_score' => 80,
            'created_at' => now(),
            'updated_at' => now(),
        ]);
        $standaloneLeadId = DB::table('crm_leads')->insertGetId([
            'customer_id' => null,
            'name' => 'Standalone CRM Lead',
            'email' => 'lead@example.test',
            'phone' => '+8801700000000',
            'whatsapp_number' => '+8801800000000',
            'status' => 'qualified',
            'source' => 'website',
            'priority' => 'high',
            'lead_score' => 90,
            'created_at' => now(),
            'updated_at' => now(),
        ]);

        $this->assertSame(['customers', 'crm', 'newsletter'], collect($audiences->sources())->pluck('key')->all());
        $preview = $audiences->preview([
            'source' => 'crm',
            'crm_status' => 'qualified',
            'crm_min_lead_score' => 70,
        ]);
        $this->assertSame(1, $preview['estimated_count']);
        $this->assertSame('Standalone CRM Lead', $preview['recipients']->first()->name);
        $this->assertSame('+8801800000000', $preview['recipients']->first()->whatsapp_number);

        $user = User::factory()->create();
        $audience = $audiences->save([
            'name' => 'Qualified standalone leads',
            'filters' => ['source' => 'crm', 'crm_status' => 'qualified'],
            'is_active' => true,
        ], null, $user->id);
        $campaign = $this->campaign($user, ['audience_id' => $audience->id]);

        app(MarketingCampaignService::class)->snapshotRecipients($campaign);

        $recipient = $campaign->recipients()->sole();
        $this->assertSame('crm', $recipient->source_type);
        $this->assertSame($standaloneLeadId, $recipient->source_id);
        $this->assertNull($recipient->customer_id);
        $this->assertSame('lead@example.test', $recipient->email);
        $this->assertSame('+8801700000000', $recipient->phone);
        $this->assertSame('+8801800000000', $recipient->whatsapp_number);

        InstalledPackage::query()->where('slug', 'crm')->update([
            'status' => InstalledPackage::STATUS_DISABLED,
        ]);
        app(PackageStatusService::class)->forget();
        $this->assertSame(['customers', 'newsletter'], collect($audiences->sources())->pluck('key')->all());
    }

    public function test_dynamic_audience_paginates_preview_and_stores_recipient_exclusions(): void
    {
        $user = User::factory()->create();
        $customers = collect(range(1, 17))->map(fn (int $number) => Customer::create([
            'customer_code' => 'CUS-DYNAMIC-'.$number,
            'name' => 'Dynamic Customer '.$number,
            'email' => 'dynamic'.$number.'@example.test',
            'status' => 'active',
        ]));
        $service = app(MarketingAudienceService::class);

        $firstPage = $service->preview(['source' => 'customers', 'has_email' => true], 1, 15);

        $this->assertSame(17, $firstPage['estimated_count']);
        $this->assertCount(15, $firstPage['recipients']);
        $this->assertTrue($firstPage['pagination']['has_more']);

        $audience = $service->save([
            'name' => 'Dynamic email customers',
            'filters' => [
                'source' => 'customers',
                'has_email' => true,
                'exclude_recipient_ids' => [$customers->first()->id],
            ],
            'is_active' => true,
        ], null, $user->id);

        $this->assertSame(16, $audience->estimated_count);
        $this->assertSame([$customers->first()->id], $audience->filters['exclude_recipient_ids']);

        Customer::create([
            'customer_code' => 'CUS-DYNAMIC-NEW',
            'name' => 'New Matching Customer',
            'email' => 'new-dynamic@example.test',
            'status' => 'active',
        ]);

        $this->assertSame(17, $service->recipientQuery($audience->filters)->count());
    }

    public function test_single_location_is_hidden_by_default_and_multiple_locations_are_searchable(): void
    {
        Customer::create([
            'customer_code' => 'CUS-LOCATION-1',
            'name' => 'Dhaka Customer',
            'status' => 'active',
            'present_country' => 'Bangladesh',
            'present_state' => 'Dhaka Division',
            'present_city' => 'Dhaka',
        ]);
        $service = app(MarketingAudienceService::class);
        $customerSource = collect($service->sources())->firstWhere('key', 'customers');
        $country = collect($customerSource['filters'])->firstWhere('key', 'country');

        $this->assertSame('hidden', $country['type']);
        $this->assertSame('Bangladesh', $country['default_value']);

        Customer::create([
            'customer_code' => 'CUS-LOCATION-2',
            'name' => 'Kathmandu Customer',
            'status' => 'active',
            'present_country' => 'Nepal',
            'present_state' => 'Bagmati',
            'present_city' => 'Kathmandu',
        ]);
        $customerSource = collect($service->sources())->firstWhere('key', 'customers');
        $country = collect($customerSource['filters'])->firstWhere('key', 'country');

        $this->assertSame('searchable-select', $country['type']);
        $this->assertSame(['Bangladesh', 'Nepal'], $country['options']);
    }

    public function test_customer_segmentation_uses_one_searchable_tag_filter(): void
    {
        Customer::create([
            'customer_code' => 'CUS-TAGS-1',
            'name' => 'Tagged Customer One',
            'status' => 'active',
            'tags' => ['Repeat Buyer', 'High Value'],
        ]);
        Customer::create([
            'customer_code' => 'CUS-TAGS-2',
            'name' => 'Tagged Customer Two',
            'status' => 'active',
            'tags' => ['Repeat Buyer'],
        ]);

        $customerSource = collect(app(MarketingAudienceService::class)->sources())
            ->firstWhere('key', 'customers');
        $filters = collect($customerSource['filters']);
        $tag = $filters->firstWhere('key', 'tag');

        $this->assertNull($filters->firstWhere('key', 'customer_group'));
        $this->assertSame('Customer tags', $tag['label']);
        $this->assertSame('searchable-select', $tag['type']);
        $this->assertSame(['High Value', 'Repeat Buyer'], $tag['options']);
    }

    public function test_customer_presets_cover_practical_lifecycle_audiences(): void
    {
        $source = collect(app(MarketingAudienceService::class)->sources())
            ->firstWhere('key', 'customers');
        $presets = collect($source['presets'])->keyBy('name');

        $this->assertSame(['max_order_count' => 0], $presets['No orders yet']['filters']);
        $this->assertSame(
            ['min_order_count' => 1, 'max_order_count' => 1],
            $presets['First-time customers']['filters'],
        );
        $this->assertSame(['min_order_count' => 2], $presets['Repeat customers']['filters']);
        $this->assertSame(['inactive_days' => 90], $presets['Inactive for 90 days']['filters']);
    }

    public function test_audience_list_includes_campaign_usage_count(): void
    {
        $user = User::factory()->create();
        $campaign = $this->campaign($user);
        $unused = MarketingAudience::create([
            'name' => 'Unused audience',
            'filters' => ['source' => 'customers'],
            'estimated_count' => 0,
            'is_active' => true,
            'created_by' => $user->id,
        ]);

        $audiences = app(MarketingAudienceService::class)
            ->paginate(['per_page' => 100])
            ->getCollection()
            ->keyBy('id');

        $this->assertSame(1, $audiences[$campaign->audience_id]->campaigns_count);
        $this->assertSame(0, $audiences[$unused->id]->campaigns_count);
    }

    private function campaign(User $user, array $attributes = []): MarketingCampaign
    {
        $audience = MarketingAudience::create([
            'name' => fake()->unique()->words(3, true),
            'filters' => [],
            'estimated_count' => 20,
            'is_active' => true,
            'created_by' => $user->id,
        ]);

        return MarketingCampaign::create(array_merge([
            'public_id' => fake()->uuid(),
            'name' => fake()->unique()->words(3, true),
            'objective' => 'promotion',
            'audience_id' => $audience->id,
            'status' => 'draft',
            'sending_schedule' => [
                'operating_days' => range(1, 7),
                'sending_hours_enabled' => true,
                'sending_hours_start' => '09:00',
                'sending_hours_end' => '21:00',
            ],
            'created_by' => $user->id,
            'updated_by' => $user->id,
        ], $attributes))->load('audience');
    }

    private function emailSender(User $user, array $attributes = []): CommunicationAccount
    {
        return CommunicationAccount::query()->create(array_merge([
            'label' => fake()->unique()->words(2, true),
            'channel' => 'email',
            'provider' => 'smtp',
            'is_active' => true,
            'is_verified' => true,
            'is_default_marketing' => false,
            'priority' => 100,
            'health_status' => 'healthy',
            'created_by' => $user->id,
            'updated_by' => $user->id,
        ], $attributes));
    }

    private function enableMarketingQueue(): void
    {
        InstalledPackage::updateOrCreate(['slug' => 'marketing'], [
            'name' => 'Marketing',
            'status' => InstalledPackage::STATUS_ENABLED,
        ]);
        QueueGlobalSetting::current()->update([
            'is_enabled' => true,
            'async_enabled' => true,
            'maintenance_mode' => false,
            'default_connection' => 'database',
        ]);
        QueueFeatureSetting::updateOrCreate(['feature_key' => 'marketing_campaign'], [
            'feature_name' => 'Marketing Campaign',
            'module_slug' => 'marketing',
            'job_class' => DispatchMarketingCampaign::class,
            'is_enabled' => true,
            'run_async' => true,
            'queue_name' => 'bulk',
            'priority' => 'custom',
            'delay_seconds' => 0,
        ]);
        app(QueueSettingsCacheService::class)->clear();
    }
}
