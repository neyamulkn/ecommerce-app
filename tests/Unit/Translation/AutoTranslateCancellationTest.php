<?php

namespace Tests\Unit\Translation;

use App\Http\Controllers\Api\V1\TranslationController;
use App\Jobs\AutoTranslateLanguageTranslations;
use App\Services\MachineTranslationService;
use Illuminate\Support\Facades\Cache;
use Mockery;
use Tests\TestCase;

class AutoTranslateCancellationTest extends TestCase
{
    public function test_a_queued_translation_can_be_stopped_immediately(): void
    {
        $jobId = 'queued-translation-test';
        $this->putStatus($jobId, 'queued');

        $response = app(TranslationController::class)->cancelAutoTranslateLanguage($jobId);
        $status = $response->getData(true);

        $this->assertSame('cancelled', $status['status']);
        $this->assertSame('cancelled', Cache::get($this->cacheKey($jobId))['status']);
    }

    public function test_a_running_translation_requests_a_safe_stop(): void
    {
        $jobId = 'running-translation-test';
        $this->putStatus($jobId, 'running');

        $response = app(TranslationController::class)->cancelAutoTranslateLanguage($jobId);

        $this->assertSame('cancel_requested', $response->getData(true)['status']);
    }

    public function test_a_cancelled_queued_job_exits_without_using_the_provider(): void
    {
        $jobId = 'cancelled-job-test';
        $this->putStatus($jobId, 'cancelled');
        $translator = Mockery::mock(MachineTranslationService::class);
        $translator->shouldNotReceive('configured');
        $translator->shouldNotReceive('translateBatch');

        (new AutoTranslateLanguageTranslations('bn', 'en', null, $jobId))->handle($translator);

        $this->assertSame('cancelled', Cache::get($this->cacheKey($jobId))['status']);
    }

    private function putStatus(string $jobId, string $status): void
    {
        Cache::put($this->cacheKey($jobId), [
            'id' => $jobId,
            'status' => $status,
            'target' => 'bn',
            'source' => 'en',
            'total' => 100,
            'processed' => 0,
            'saved' => 0,
            'created_at' => now()->toISOString(),
        ], now()->addMinutes(5));
    }

    private function cacheKey(string $jobId): string
    {
        return AutoTranslateLanguageTranslations::statusCacheKey($jobId);
    }
}
