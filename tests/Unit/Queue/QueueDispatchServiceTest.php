<?php

namespace Tests\Unit\Queue;

use App\Models\QueueFeatureSetting;
use App\Models\QueueGlobalSetting;
use App\Services\Queue\QueueDispatchService;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Cache;
use Tests\TestCase;

class QueueDispatchServiceTest extends TestCase
{
    use RefreshDatabase;

    public function test_dispatch_service_runs_sync_when_immediate_connection_is_selected(): void
    {
        QueueGlobalSetting::current()->update([
            'default_connection' => 'sync',
            'async_enabled' => false,
        ]);

        QueueDispatchService::dispatch('translations', new QueueDispatchServiceTestJob());

        $this->assertTrue(Cache::get('queue-dispatch-service-test-job'));
        $this->assertDatabaseMissing('queue_job_logs', [
            'feature_key' => 'translations',
            'status' => 'skipped',
        ]);
    }

    public function test_dispatch_service_skips_disabled_feature(): void
    {
        QueueGlobalSetting::current();
        QueueFeatureSetting::create([
            'feature_key' => 'translations',
            'feature_name' => 'Translations',
            'is_enabled' => false,
            'run_async' => true,
            'queue_name' => 'low',
            'priority' => 'low',
        ]);

        QueueDispatchService::dispatch('translations', new QueueDispatchServiceTestJob());

        $this->assertFalse((bool) Cache::get('queue-dispatch-service-test-job', false));
        $this->assertDatabaseHas('queue_job_logs', [
            'feature_key' => 'translations',
            'status' => 'skipped',
        ]);
    }
}

class QueueDispatchServiceTestJob implements ShouldQueue
{
    use Queueable;

    public function handle(): void
    {
        Cache::put('queue-dispatch-service-test-job', true);
    }
}
