<?php

namespace Tests\Unit\Queue;

use App\Models\QueueFeatureSetting;
use App\Models\QueueGlobalSetting;
use App\Models\QueueWorkerHeartbeat;
use App\Services\ImportExport\ImportExportProcessingManager;
use App\Services\Queue\QueueAvailabilityService;
use App\Services\Queue\QueueSettingsCacheService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Cache;
use Tests\TestCase;

class QueueAvailabilityServiceTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        config(['queue.default' => 'database']);
        Cache::forget(QueueSettingsCacheService::CACHE_KEY);
        QueueGlobalSetting::current()->update([
            'is_enabled' => true,
            'async_enabled' => true,
            'maintenance_mode' => false,
        ]);
        QueueFeatureSetting::query()->create([
            'feature_key' => 'translations',
            'feature_name' => 'Translations',
            'is_enabled' => true,
            'run_async' => true,
            'queue_name' => 'low',
            'priority' => 'low',
        ]);
    }

    public function test_bulk_translation_can_be_queued_while_the_worker_is_offline(): void
    {
        $status = app(QueueAvailabilityService::class)->forFeature('translations', 'low');

        $this->assertSame('waiting', $status['state']);
        $this->assertTrue($status['can_queue']);
        $this->assertFalse($status['worker_online']);
        $this->assertSame('low', $status['queue']);
    }

    public function test_recent_worker_heartbeat_marks_the_matching_queue_ready(): void
    {
        QueueWorkerHeartbeat::query()->create([
            'worker_name' => 'test-worker',
            'server_name' => 'test-server',
            'queue_connection' => 'database',
            'queues' => ['low'],
            'last_seen_at' => now(),
            'status' => 'online',
        ]);

        $status = app(QueueAvailabilityService::class)->forFeature('translations', 'low');

        $this->assertSame('ready', $status['state']);
        $this->assertTrue($status['can_queue']);
        $this->assertTrue($status['worker_online']);
    }

    public function test_import_export_auto_mode_keeps_its_browser_fallback(): void
    {
        $manager = app(ImportExportProcessingManager::class);

        $this->assertSame('browser', $manager->resolveDriver('bulk'));
    }
}
