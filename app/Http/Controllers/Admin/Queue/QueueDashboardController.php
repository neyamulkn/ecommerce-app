<?php

namespace App\Http\Controllers\Admin\Queue;

use App\Http\Controllers\Admin\Queue\Concerns\AuthorizesQueueAdmin;
use App\Http\Controllers\Controller;
use App\Http\Requests\Admin\Queue\TestQueueJobRequest;
use App\Jobs\TestQueueJob;
use App\Models\QueueJobLog;
use App\Services\Queue\QueueHealthService;
use App\Services\Queue\QueueSettingsService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Str;
use Throwable;

class QueueDashboardController extends Controller
{
    use AuthorizesQueueAdmin;

    public function __invoke(Request $request, QueueHealthService $service): JsonResponse
    {
        $this->ensureQueueAdmin($request);

        return response()->json(['success' => true, 'data' => $service->dashboard()]);
    }

    public function test(TestQueueJobRequest $request, QueueSettingsService $settings): JsonResponse
    {
        $global = $settings->global();
        $configuredConnection = $settings->validateConnection((string) config('queue.default', 'database'));
        $queue = $settings->sanitizeQueueName($global->default_queue);
        $syncOnly = ! $global->async_enabled
            || $global->maintenance_mode
            || $configuredConnection === 'sync';
        $connection = $syncOnly ? 'sync' : $configuredConnection;
        $testRunId = (string) Str::uuid();
        $job = (new TestQueueJob($testRunId, $request->user()?->id))
            ->onConnection($connection)
            ->onQueue($queue);

        QueueJobLog::query()->create([
            'job_uuid' => $testRunId,
            'job_name' => TestQueueJob::class,
            'feature_key' => 'test_job',
            'queue_connection' => $connection,
            'queue_name' => $queue,
            'status' => 'dispatched',
            'payload_summary' => [
                'source' => 'admin_queue_test',
                'mode' => $syncOnly ? 'sync' : 'async',
                'configured_connection' => $configuredConnection,
            ],
            'created_by' => $request->user()?->id,
        ]);

        try {
            $syncOnly ? dispatch_sync($job) : dispatch($job);
        } catch (Throwable $exception) {
            QueueJobLog::query()->where('job_uuid', $testRunId)->update([
                'status' => 'failed',
                'finished_at' => now(),
                'error_message' => mb_substr($exception->getMessage(), 0, 1000),
            ]);

            return response()->json([
                'success' => false,
                'message' => 'Queue test could not be dispatched.',
                'data' => $this->testResult(QueueJobLog::query()->where('job_uuid', $testRunId)->firstOrFail()),
            ], 500);
        }

        $result = $this->testResult(QueueJobLog::query()->where('job_uuid', $testRunId)->firstOrFail());

        return response()->json([
            'success' => true,
            'message' => $result['message'],
            'data' => $result,
        ]);
    }

    public function testStatus(Request $request, string $testRunId): JsonResponse
    {
        $this->ensureQueueAdmin($request);

        $log = QueueJobLog::query()
            ->where('job_uuid', $testRunId)
            ->where('feature_key', 'test_job')
            ->firstOrFail();

        return response()->json([
            'success' => true,
            'data' => $this->testResult($log),
        ]);
    }

    private function testResult(QueueJobLog $log): array
    {
        $mode = $log->payload_summary['mode'] ?? ($log->queue_connection === 'sync' ? 'sync' : 'async');
        $status = match (true) {
            $log->status === 'failed' => 'failed',
            $log->status === 'completed' && $mode === 'sync' => 'sync_only',
            $log->status === 'completed' => 'working',
            $log->created_at?->lt(now()->subSeconds(10)) => 'waiting',
            default => 'checking',
        };

        $message = match ($status) {
            'working' => 'Queue worker is working correctly.',
            'sync_only' => 'Synchronous processing works. A background worker was not tested because Queue Manager is using safe sync mode.',
            'failed' => $log->error_message ?: 'Queue test failed.',
            'waiting' => 'The job is queued, but no worker response has been received yet. Check the worker setup.',
            default => 'Test job queued. Waiting for a worker response…',
        };

        return [
            'test_run_id' => $log->job_uuid,
            'status' => $status,
            'message' => $message,
            'connection' => $log->queue_connection,
            'queue' => $log->queue_name,
            'completed_at' => $log->finished_at?->toIso8601String(),
            'is_terminal' => in_array($status, ['working', 'sync_only', 'failed'], true),
        ];
    }
}
