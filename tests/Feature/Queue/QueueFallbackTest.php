<?php

namespace Tests\Feature\Queue;

use App\Models\NotificationDelivery;
use App\Models\QueueWorkerHeartbeat;
use App\Models\User;
use App\Services\Communication\CommunicationSender;
use App\Services\NotificationService;
use App\Services\Queue\QueueFallbackService;
use App\Services\Queue\QueueSettingsService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Mockery;
use Symfony\Component\Mailer\Exception\TransportException;
use Tests\TestCase;

class QueueFallbackTest extends TestCase
{
    use RefreshDatabase;

    private int $sent = 0;

    private int $failures = 0;

    protected function setUp(): void
    {
        parent::setUp();

        $sender = Mockery::mock(CommunicationSender::class);
        $sender->shouldReceive('candidates')->andReturn(collect());
        $sender->shouldReceive('email')->andReturnUsing(function () {
            if ($this->failures > 0) {
                $this->failures--;

                throw new TransportException('Mail server is busy.');
            }

            $this->sent++;

            return null;
        });
        $this->app->instance(CommunicationSender::class, $sender);
        config(['mail.default' => 'smtp', 'mail.mailers.smtp.host' => 'mail.example.test', 'mail.from.address' => 'shop@example.test']);

        $this->app->make(QueueSettingsService::class)->syncDiscoveredFeatures();
        $this->fallback()->actAsWebRequest();
    }

    public function test_email_is_stored_then_sent_after_the_response_without_cron_or_worker(): void
    {
        foreach (['sync', 'database'] as $index => $connection) {
            config(['queue.default' => $connection]);
            $delivery = $this->notify();

            $this->assertSame($index, $this->sent, 'Nothing is sent while the visitor is waiting.');
            $this->assertSame(1, $this->fallback()->waiting());

            $this->fallback()->finishRequest();

            $this->assertSame($index + 1, $this->sent);
            $this->assertSame(NotificationDelivery::STATUS_SENT, $delivery->refresh()->status);
            $this->assertSame(0, DB::table('jobs')->count());
        }
    }

    public function test_failed_email_is_kept_and_sent_by_a_later_visit(): void
    {
        $this->failures = 1;
        $delivery = $this->notify();
        $this->fallback()->finishRequest();

        $this->assertSame('Mail server is busy.', $delivery->refresh()->error_message);
        $this->assertSame(1, DB::table('jobs')->count());

        $this->travel(2)->minutes();
        Cache::flush();
        $this->fallback()->finishRequest();

        $this->assertSame(NotificationDelivery::STATUS_SENT, $delivery->refresh()->status);
        $this->assertSame(1, $this->sent);
    }

    public function test_online_worker_keeps_the_job_for_itself(): void
    {
        config(['queue.default' => 'database']);
        $worker = $this->worker();
        $this->notify();
        $this->fallback()->finishRequest();

        $this->assertSame(0, $this->sent);
        $this->assertSame(1, DB::table('jobs')->count());

        // The cron job stops: the website takes over what was left behind.
        $worker->update(['last_seen_at' => now()->subMinutes(10)]);
        $this->fallback()->finishRequest();
        $this->assertSame(0, $this->sent, 'Waiting jobs are looked up at most once a minute.');

        $this->travel(61)->seconds();
        $this->fallback()->finishRequest();
        $this->assertSame(1, $this->sent);
    }

    public function test_two_requests_never_send_at_the_same_time(): void
    {
        $this->notify();
        $lock = Cache::lock('queue_fallback:running', 30);
        $this->assertTrue($lock->get());

        $this->assertSame(0, $this->fallback()->work(5));
        $lock->release();
        $this->assertSame(1, $this->fallback()->work(5));
        $this->assertSame(1, $this->sent);
    }

    private function fallback(): QueueFallbackService
    {
        return $this->app->make(QueueFallbackService::class);
    }

    private function worker(): QueueWorkerHeartbeat
    {
        return QueueWorkerHeartbeat::query()->create([
            'worker_name' => 'scheduler@test',
            'queue_connection' => 'database',
            'queues' => ['high', 'default'],
            'last_seen_at' => now(),
            'status' => 'online',
        ]);
    }

    private function notify(): NotificationDelivery
    {
        $notification = $this->app->make(NotificationService::class)->send(
            type: 'test',
            title: 'Order confirmed',
            message: 'Thank you.',
            recipientIds: User::factory()->create()->id,
            channels: ['email'],
        );

        return $notification->deliveries()->firstOrFail();
    }
}
